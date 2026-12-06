/**
 * Block-pinned ENSv2 provider resolution that fails closed (FR-01, R6, C2).
 * Reads go through viem's Universal Resolver (ENSv2 on Sepolia). No config fallback: a missing,
 * mismatched or malformed record returns a non-OK status and must not authorize anything.
 * Resolution is a discovery hint, not authority; on-chain policy remains authoritative.
 */
import type {Address,Hash} from 'viem';
import {normalize} from 'viem/ens';
import {ENDPOINT_KEY} from './config';
export type EnsReader={
 getBlock:(a?:{blockNumber?:bigint})=>Promise<{number:bigint|null;hash:Hash|null}>;
 getEnsAddress:(a:{name:string;blockNumber?:bigint})=>Promise<Address|null>;
 getEnsText:(a:{name:string;key:string;blockNumber?:bigint})=>Promise<string|null>;
 getEnsResolver:(a:{name:string;blockNumber?:bigint})=>Promise<Address>;
};
export type ResolveStatus='OK'|'INVALID_NAME'|'NOT_FOUND'|'ADDRESS_MISMATCH'|'ENDPOINT_MISSING'|'ENDPOINT_MALFORMED'|'RESOLUTION_ERROR';
export type Resolution={status:ResolveStatus;name:string;block:string|null;blockHash:Hash|null;addr:Address|null;resolver:Address|null;endpoint:string|null;detail?:string};
const LOCAL_HOSTS=new Set(['127.0.0.1','localhost','[::1]']);
/** Accepts https anywhere, http only on a local development host; no credentials, max 256 chars. */
export function checkEndpoint(v:string):string|null{
 if(v.length>256)return 'longer than 256 characters';
 let u:URL;try{u=new URL(v);}catch{return 'not a URL';}
 if(u.username||u.password)return 'contains credentials';
 if(u.protocol==='https:')return null;
 if(u.protocol==='http:'&&LOCAL_HOSTS.has(u.hostname))return null;
 return `protocol ${u.protocol} not allowed for host ${u.hostname}`;
}
export async function resolveProvider(r:EnsReader,name:string,expect:{addr:Address;endpointRequired:boolean},blockNumber?:bigint):Promise<Resolution>{
 const base:Resolution={status:'RESOLUTION_ERROR',name,block:null,blockHash:null,addr:null,resolver:null,endpoint:null};
 let n:string;try{n=normalize(name);}catch(e){return {...base,status:'INVALID_NAME',detail:(e as Error).message.slice(0,120)};}
 if(n!==name)return {...base,status:'INVALID_NAME',detail:`not normalized (normalizes to ${n})`};
 try{
  const b=await r.getBlock(blockNumber===undefined?undefined:{blockNumber});if(b.number===null)throw new Error('pending block');
  const at={name:n,blockNumber:b.number};
  const [addr,endpoint,resolver]=await Promise.all([r.getEnsAddress(at),r.getEnsText({...at,key:ENDPOINT_KEY}),r.getEnsResolver(at).catch(()=>null)]);
  const res:Resolution={...base,block:b.number.toString(),blockHash:b.hash,addr:addr??null,resolver:resolver??null,endpoint:endpoint||null};
  if(!addr)return {...res,status:'NOT_FOUND'};
  if(addr.toLowerCase()!==expect.addr.toLowerCase())return {...res,status:'ADDRESS_MISMATCH',detail:`resolved ${addr}, expected ${expect.addr}`};
  if(expect.endpointRequired){if(!endpoint)return {...res,status:'ENDPOINT_MISSING'};const bad=checkEndpoint(endpoint);if(bad)return {...res,status:'ENDPOINT_MALFORMED',detail:bad};}
  return {...res,status:'OK'};
 }catch{return {...base,status:'RESOLUTION_ERROR',detail:'Sepolia ENS resolution could not complete. Retry shortly.'};}
}
/** A prior resolution is usable only if a fresh read at a later block returns the same addr and endpoint. */
export async function assertStillCurrent(r:EnsReader,prev:Resolution,expect:{addr:Address;endpointRequired:boolean}):Promise<Resolution>{
 if(prev.status!=='OK')return prev;
 const now=await resolveProvider(r,prev.name,expect);
 if(now.status!=='OK')return now;
 if(now.endpoint!==prev.endpoint||now.addr?.toLowerCase()!==prev.addr?.toLowerCase())return {...now,status:'RESOLUTION_ERROR',detail:`record changed since block ${prev.block}; re-run discovery`};
 return now;
}
