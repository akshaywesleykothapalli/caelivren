/**
 * Supplier manifest fetch for ENS-discovered endpoints (FR-01, NFR-17, docs/08 "ENS/provider URLs are untrusted").
 * The URL comes from an ENS text record, so it is attacker-controllable:
 *  - https only; http only to a loopback host and only in local mode;
 *  - no credentials in the URL;
 *  - every DNS answer must be a public address (loopback allowed only in local mode);
 *  - the socket connects to the address that was checked (pinned lookup; no second DNS query, so no rebinding);
 *  - no redirects; 5 s total timeout; at most 64 KiB; JSON content type; strict schema.
 * The manifest is a discovery hint. It can only narrow the candidate universe inside the intent's immutable
 * hard bounds; it never widens them and is never authority (on-chain policy is).
 */
import http from 'node:http';
import https from 'node:https';
import {lookup as dnsLookup} from 'node:dns/promises';
import {BlockList,isIP} from 'node:net';
import {performance} from 'node:perf_hooks';
import {getAddress,isAddress,keccak256,toHex,type Address,type Hex} from 'viem';
import type {HardConstraints} from '../protocol/types';

export const MANIFEST_SCHEMA='caelivren.supplier-manifest.v1';
export const MANIFEST_LIMITS={timeoutMs:5000,maxBytes:64*1024,maxTokens:8,maxFees:4} as const;
export const FEE_TIERS=[100,500,3000,10000] as const;

export type SupplierManifest={schema:typeof MANIFEST_SCHEMA;name:string;supplier:Address;chainId:number;acceptedOutputTokens:Address[];acceptedFeeTiers?:number[];note?:string};
export type ManifestStatus='OK'|'ENDPOINT_BLOCKED'|'DNS_FAILED'|'FETCH_FAILED'|'TIMEOUT'|'REDIRECT'|'BAD_STATUS'|'NOT_JSON'|'TOO_LARGE'|'SCHEMA_INVALID'|'IDENTITY_MISMATCH';
export type ManifestResult={status:ManifestStatus;url:string;detail?:string;manifest?:SupplierManifest;digest?:Hex;bytes?:number;fetchedAt:string};
type Answer={address:string;family:number};
export type FetchOptions={local:boolean;expect:{name:string;supplier:Address;chainId:number};resolve?:(host:string)=>Promise<Answer[]>;timeoutMs?:number;maxBytes?:number};

/** Local mode (loopback endpoints) is on outside production unless CAELIVREN_LOCAL_ENDPOINTS=0; in production only with =1. */
export function localEndpointsAllowed(env:NodeJS.ProcessEnv=process.env):boolean{
 if(env.CAELIVREN_LOCAL_ENDPOINTS==='1')return true;
 if(env.CAELIVREN_LOCAL_ENDPOINTS==='0')return false;
 return env.NODE_ENV!=='production';
}

const blocked=new BlockList();
for(const [a,p] of [['0.0.0.0',8],['10.0.0.0',8],['100.64.0.0',10],['127.0.0.0',8],['169.254.0.0',16],['172.16.0.0',12],['192.0.0.0',24],['192.0.2.0',24],['192.88.99.0',24],['192.168.0.0',16],['198.18.0.0',15],['198.51.100.0',24],['203.0.113.0',24],['224.0.0.0',4],['240.0.0.0',4]] as const)blocked.addSubnet(a,p,'ipv4');
for(const [a,p] of [['::',128],['::1',128],['64:ff9b::',96],['64:ff9b:1::',48],['100::',64],['2001::',23],['2001:db8::',32],['2002::',16],['3fff::',20],['fc00::',7],['fe80::',10],['fec0::',10],['ff00::',8]] as const)blocked.addSubnet(a,p,'ipv6');
const globalV6=new BlockList();globalV6.addSubnet('2000::',3,'ipv6');
const loop=new BlockList();loop.addSubnet('127.0.0.0',8,'ipv4');loop.addAddress('::1','ipv6');

/** 'public' | 'loopback' | 'blocked' for one literal IP address. IPv4-mapped IPv6 is judged by its IPv4 part. */
export function classifyIp(ip:string):'public'|'loopback'|'blocked'{
 const v=isIP(ip);if(!v)return 'blocked';
 if(v===6){
  if(ip.includes('%'))return 'blocked';
  const normalized=new URL(`http://[${ip}]/`).hostname.slice(1,-1);
  const mapped=/^::ffff:([0-9a-f]{1,4}):([0-9a-f]{1,4})$/i.exec(normalized);
  if(mapped){const a=parseInt(mapped[1],16),b=parseInt(mapped[2],16);return classifyIp([a>>8,a&255,b>>8,b&255].join('.'));}
 }
 const t=v===4?'ipv4':'ipv6';
 if(loop.check(ip,t))return 'loopback';
 return blocked.check(ip,t)||(v===6&&!globalV6.check(ip,'ipv6'))?'blocked':'public';
}

/** URL-level rule (before DNS). Returns a reason or null. */
export function checkManifestUrl(raw:string,local:boolean):string|null{
 if(raw.length>256)return 'longer than 256 characters';
 let u:URL;try{u=new URL(raw);}catch{return 'not a URL';}
 if(u.username||u.password)return 'contains credentials';
 const host=u.hostname.replace(/^\[|\]$/g,'');
 const isLoopName=host==='localhost'||classifyIp(host)==='loopback';
 if(isLoopName&&!local)return 'loopback endpoint outside local mode';
 if(u.protocol==='https:')return null;
 if(u.protocol==='http:'&&isLoopName)return null;
 return `protocol ${u.protocol} not allowed for host ${host}`;
}

function validate(j:unknown,expect:FetchOptions['expect']):{ok:true;m:SupplierManifest}|{ok:false;status:ManifestStatus;detail:string}{
 const bad=(detail:string)=>({ok:false as const,status:'SCHEMA_INVALID' as const,detail});
 if(!j||typeof j!=='object'||Array.isArray(j))return bad('not an object');
 const o=j as Record<string,unknown>;
 const allowed=new Set(['schema','name','supplier','chainId','acceptedOutputTokens','acceptedFeeTiers','note']);
 for(const k of Object.keys(o))if(!allowed.has(k))return bad(`unknown field ${k.slice(0,40)}`);
 if(o.schema!==MANIFEST_SCHEMA)return bad('schema');
 if(typeof o.name!=='string'||o.name.length>255)return bad('name');
 if(typeof o.supplier!=='string'||!isAddress(o.supplier,{strict:false}))return bad('supplier');
 if(o.chainId!==expect.chainId)return bad('chainId');
 const toks=o.acceptedOutputTokens;
 if(!Array.isArray(toks)||!toks.length||toks.length>MANIFEST_LIMITS.maxTokens||!toks.every(t=>typeof t==='string'&&isAddress(t,{strict:false})))return bad('acceptedOutputTokens');
 let fees:number[]|undefined;
 if(o.acceptedFeeTiers!==undefined){const f=o.acceptedFeeTiers;
  if(!Array.isArray(f)||!f.length||f.length>MANIFEST_LIMITS.maxFees||!f.every(x=>(FEE_TIERS as readonly unknown[]).includes(x)))return bad('acceptedFeeTiers');
  fees=[...new Set(f as number[])];}
 if(o.note!==undefined&&(typeof o.note!=='string'||o.note.length>280))return bad('note');
 const m:SupplierManifest={schema:MANIFEST_SCHEMA,name:o.name,supplier:getAddress(o.supplier),chainId:expect.chainId,acceptedOutputTokens:[...new Set((toks as string[]).map(t=>getAddress(t)))],...(fees?{acceptedFeeTiers:fees}:{}),...(o.note!==undefined?{note:o.note as string}:{})};
 if(m.name!==expect.name)return {ok:false,status:'IDENTITY_MISMATCH',detail:'manifest name differs from the ENS name'};
 if(m.supplier!==getAddress(expect.supplier))return {ok:false,status:'IDENTITY_MISMATCH',detail:'manifest supplier differs from the ENS address'};
 return {ok:true,m};
}

/** Fetch and validate a supplier manifest. Never throws; every failure is a non-OK status (fail closed). */
export async function fetchManifest(url:string,o:FetchOptions):Promise<ManifestResult>{
 const fetchedAt=new Date().toISOString();const r=(status:ManifestStatus,detail?:string):ManifestResult=>({status,url,fetchedAt,...(detail?{detail}:{})});
 const why=checkManifestUrl(url,o.local);if(why)return r('ENDPOINT_BLOCKED',why);
 const u=new URL(url);const host=u.hostname.replace(/^\[|\]$/g,'');
 const timeoutMs=o.timeoutMs??MANIFEST_LIMITS.timeoutMs,maxBytes=o.maxBytes??MANIFEST_LIMITS.maxBytes;
 const deadline=performance.now()+timeoutMs;
 let answers:Answer[];
 if(isIP(host))answers=[{address:host,family:isIP(host)}];
 else{
  let timer:ReturnType<typeof setTimeout>|undefined;
  try{
   const resolution=o.resolve?o.resolve(host):dnsLookup(host,{all:true,verbatim:true});
   const result=await Promise.race([resolution,new Promise<null>(resolve=>{timer=setTimeout(()=>resolve(null),timeoutMs);})]);
   if(result===null)return r('TIMEOUT','DNS lookup exceeded the fetch deadline');
   answers=result;
  }catch(e){return r('DNS_FAILED',String((e as Error).message).slice(0,80));}
  finally{clearTimeout(timer);}
 }
 if(!answers.length)return r('DNS_FAILED','no addresses');
 for(const a of answers){const c=classifyIp(a.address);if(c==='blocked'||(c==='loopback'&&!o.local))return r('ENDPOINT_BLOCKED','host resolves to a non-public address');}
 const pin=answers[0];
 const remaining=deadline-performance.now();if(remaining<=0)return r('TIMEOUT','DNS lookup exhausted the fetch deadline');
 const got=await new Promise<{status:ManifestStatus;detail?:string;body?:Buffer}>(done=>{
  let settled=false;const fin=(v:{status:ManifestStatus;detail?:string;body?:Buffer})=>{if(settled)return;settled=true;clearTimeout(timer);req.destroy();done(v);};
  const lib=u.protocol==='https:'?https:http;
  // Pinned lookup: the socket goes to the checked address; SNI/Host still use the name.
  const lookup=((_h:string,opts:{all?:boolean},cb:(...a:unknown[])=>void)=>opts?.all?cb(null,[{address:pin.address,family:pin.family}]):cb(null,pin.address,pin.family));
  const req=lib.request({protocol:u.protocol,hostname:host,port:u.port||undefined,path:u.pathname+u.search,method:'GET',lookup:lookup as never,headers:{accept:'application/json','user-agent':'caelivren-discovery/1'},...(u.protocol==='https:'&&!isIP(host)?{servername:host}:{}),agent:false},res=>{
   const s=res.statusCode??0;
   if(s>=300&&s<400)return fin({status:'REDIRECT',detail:`HTTP ${s}; redirects are not followed`});
   if(s!==200)return fin({status:'BAD_STATUS',detail:`HTTP ${s}`});
   if(!/^application\/(?:[\w.+-]+\+)?json\b/i.test(String(res.headers['content-type']??'')))return fin({status:'NOT_JSON',detail:'content-type is not JSON'});
   const len=Number(res.headers['content-length']);if(Number.isFinite(len)&&len>maxBytes)return fin({status:'TOO_LARGE',detail:`over ${maxBytes} bytes`});
   const chunks:Buffer[]=[];let n=0;
   res.on('data',(c:Buffer)=>{n+=c.length;if(n>maxBytes)return fin({status:'TOO_LARGE',detail:`over ${maxBytes} bytes`});chunks.push(c);});
   res.on('end',()=>fin({status:'OK',body:Buffer.concat(chunks)}));
   res.on('error',e=>fin({status:'FETCH_FAILED',detail:String(e.message).slice(0,80)}));
  });
  const timer=setTimeout(()=>fin({status:'TIMEOUT',detail:`no complete response in ${timeoutMs} ms`}),remaining);
  req.on('error',e=>fin({status:'FETCH_FAILED',detail:String(e.message).slice(0,80)}));
  req.end();
 });
 if(got.status!=='OK'||!got.body)return r(got.status,got.detail);
 let j:unknown;try{j=JSON.parse(got.body.toString('utf8'));}catch{return r('NOT_JSON','body is not valid JSON');}
 const v=validate(j,o.expect);if(!v.ok)return r(v.status,v.detail);
 return {status:'OK',url,fetchedAt,manifest:v.m,digest:keccak256(toHex(got.body)),bytes:got.body.length};
}

/** Candidate universe = intent hard bounds ∩ manifest acceptance. The manifest can only narrow, never widen. */
export function universeFor(hard:Pick<HardConstraints,'outputs'|'fees'>,m:SupplierManifest){
 const toks=new Set(m.acceptedOutputTokens.map(t=>t.toLowerCase()));
 const outputs=hard.outputs.filter(x=>toks.has(x.token.toLowerCase()));
 const fees=m.acceptedFeeTiers?hard.fees.filter(f=>m.acceptedFeeTiers!.includes(f)):[...hard.fees];
 const excluded=[...hard.outputs.filter(x=>!toks.has(x.token.toLowerCase())).map(x=>`output ${x.token} not accepted by supplier`),...hard.fees.filter(f=>!fees.includes(f)).map(f=>`fee ${f} not accepted by supplier`)];
 return {outputs,fees,excluded};
}
