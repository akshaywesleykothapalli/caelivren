/** Authenticated mutation boundary: origin/CSRF, current participants, shared rate limits and durable idempotency. */
import {GuardController} from '@bloxchain/sdk';
import {sepolia} from 'viem/chains';
import type {Address,Hex} from 'viem';
import {assertOrigin,assertCsrf,requireSession,rateLimit,digest,type Session} from './auth';
import {ApiError,handle,body,fail} from './errors';
import {getDb,tx,now} from './db';
import {ctx,rpc} from './context';
import {getIntent} from './intents';
import {loadPlan} from './plans';
import {withRequestSession} from './request-context';
const inFlight=new Map<string,Promise<Response>>();
const lc=(s:string)=>s.toLowerCase();
export async function accountActor(account:Address,actor:Address){
 const c=ctx(),g=new GuardController(c.pc,undefined,account,sepolia),owner=await rpc(()=>g.owner());
 const roles=await rpc(()=>g.getWalletRoles(actor,owner));
 if(!roles.length)throw new ApiError('AUTHORITY_MISMATCH','This session is not a current participant of the governed account.');
}
async function currentAuthority(policyId:Hex,actor:Address){
 const c=ctx(),policy=await rpc(()=>c.pc.readContract({address:c.registry,abi:c.registryAbi,functionName:'getPolicy',args:[policyId]})) as {signer:Address};
 if(lc(policy.signer)!==lc(actor))throw new ApiError('AUTHORITY_MISMATCH','The current policy authority has changed. Refresh the plan and sign in again.');
}
export async function authorizeMutation(path:string,input:Record<string,unknown>,s:Session){
 if(path==='/api/v1/intents'){if(typeof input.account!=='string'||!/^0x[0-9a-fA-F]{40}$/.test(input.account))throw new ApiError('INVALID_SCHEMA','A valid account is required.');await accountActor(input.account as Address,s.address);return;}
 const intent=path.match(/^\/api\/v1\/intents\/(0x[0-9a-fA-F]{64})\/(discover|cancel)$/);
 if(intent){await accountActor((await getIntent(intent[1] as Hex)).account,s.address);return;}
 const plan=path.match(/^\/api\/v1\/plans\/(0x[0-9a-fA-F]{64})\/(consents|preflight|settle)(?:\/(0x[0-9a-fA-F]{64})\/burn)?$/);
 if(plan){const {env}=loadPlan(plan[1] as Hex);
  if(plan[2]==='consents'){
   if(plan[3]){const row=getDb().prepare('SELECT authority,policy_id FROM consents WHERE delta_digest=? AND plan_hash=?').get(lc(plan[3]),lc(plan[1])) as {authority:string;policy_id:string}|undefined;if(!row)throw new ApiError('NOT_FOUND','Unknown consent.');if(lc(s.address)!==row.authority)throw new ApiError('AUTHORITY_MISMATCH','Only the consent authority may prepare its nonce burn.');await currentAuthority(row.policy_id as Hex,s.address);}
   else{const delta=input.delta as {authority?:unknown;policyId?:unknown}|undefined;if(!delta||typeof delta.authority!=='string'||lc(delta.authority)!==lc(s.address)||!env.required.some(a=>lc(a.authority)===lc(s.address)&&typeof delta.policyId==='string'&&lc(a.policyId)===lc(delta.policyId)))throw new ApiError('AUTHORITY_MISMATCH','Sign in as the enrolled authority whose consent you are submitting.');await currentAuthority(String(delta.policyId) as Hex,s.address);}
  }else await accountActor(env.plan.account,s.address);
  return;
 }
 const operation=path.match(/^\/api\/v1\/operations\/([^/]+)\/submitted$/);
 if(operation){const op=getDb().prepare('SELECT * FROM operations WHERE operation_id=?').get(operation[1]) as Record<string,string>|undefined;if(!op)throw new ApiError('NOT_FOUND','Unknown operation.');const r=JSON.parse(op.response_json);
  if(op.route==='burn'){if(lc(r.from)!==lc(s.address))throw new ApiError('AUTHORITY_MISMATCH','Only the consent authority may record its nonce burn.');}
  else{const account=r.account??(op.plan_hash?loadPlan(op.plan_hash as Hex).env.plan.account:null);if(!account)throw new ApiError('AUTHORITY_MISMATCH','Operation has no verified account.');await accountActor(account,s.address);}
  return;
 }
 throw new ApiError('INVALID_SCHEMA','Unknown mutation resource.');
}
function canonical(value:unknown):string{if(Array.isArray(value))return '['+value.map(canonical).join(',')+']';if(value&&typeof value==='object')return '{'+Object.keys(value).sort().map(k=>JSON.stringify(k)+':'+canonical((value as Record<string,unknown>)[k])).join(',')+'}';return JSON.stringify(value);}
type Cached={request_digest:string;state:string;owner:string;lease_until:string;status_code:number;response_json:string};
function response(row:Cached){return new Response(row.response_json,{status:row.status_code,headers:{'Content-Type':'application/json','Cache-Control':'no-store','X-Request-ID':row.owner}});}
export function mutation(req:Request,fn:(s:Session,input:Record<string,unknown>,key:string,rid:string)=>Promise<Response>){return handle(async rid=>{
 assertOrigin(req);const s=requireSession(req);assertCsrf(req,s);rateLimit('mutation:'+s.id,30);
 const url=new URL(req.url);if(url.search)throw new ApiError('INVALID_SCHEMA','Mutation routes do not accept query parameters.');
 const input=await body(req) as Record<string,unknown>,key=req.headers.get('idempotency-key')??'';
 if(!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(key))throw new ApiError('INVALID_SCHEMA','Idempotency-Key header (UUID) is required.');
 await authorizeMutation(url.pathname,input,s);
 const route=url.pathname,requestDigest=digest(canonical({method:req.method,route,body:input})),mapKey=s.id+route+key;
 const cached=tx(()=>{
  const d=getDb();d.prepare('DELETE FROM request_keys WHERE expires_at<?').run(now());
  const old=d.prepare('SELECT * FROM request_keys WHERE session_id=? AND route=? AND idempotency_key=?').get(s.id,route,key) as Cached|undefined;
  if(old&&old.request_digest!==requestDigest)throw new ApiError('IDEMPOTENCY_CONFLICT','This key was already used with a different request.');
  if(old?.state==='DONE')return old;
  if(old?.state==='IN_PROGRESS'&&old.lease_until>now())return old;
  // Expired leases may only rerun this local preparation; the operation ledger independently prevents double settlement.
  const lease=new Date(Date.now()+300000).toISOString(),expiry=new Date(Date.now()+86400000).toISOString();
  d.prepare("INSERT INTO request_keys VALUES(?,?,?,?,'IN_PROGRESS',?,?,NULL,NULL,?) ON CONFLICT(session_id,route,idempotency_key) DO UPDATE SET state='IN_PROGRESS',owner=excluded.owner,lease_until=excluded.lease_until").run(s.id,route,key,requestDigest,rid,lease,expiry);
  return null;
 });
 if(cached?.state==='DONE')return response(cached);
 if(cached){const pending=inFlight.get(mapKey);if(pending)return (await pending).clone();throw new ApiError('GOVERNANCE_UNAVAILABLE','The original request is still running or recovering. Retry this same key later.',true);}
 if(url.pathname.endsWith('/discover'))try{rateLimit('discovery:'+s.id,10);}catch(e){getDb().prepare("UPDATE request_keys SET state='RETRYABLE' WHERE session_id=? AND route=? AND idempotency_key=? AND owner=?").run(s.id,route,key,rid);throw e;}
 const work=withRequestSession(s.id,async()=>{
  let out:Response;try{out=await fn(s,input,key,rid);}catch(e){out=fail(e,rid);}
  const text=await out.clone().text(),retryable=out.status>=500||out.status===429;
  tx(()=>{const changed=getDb().prepare('UPDATE request_keys SET state=?,status_code=?,response_json=? WHERE session_id=? AND route=? AND idempotency_key=? AND owner=?').run(retryable?'RETRYABLE':'DONE',out.status,text,s.id,route,key,rid);if(changed.changes!==1)throw new ApiError('GOVERNANCE_UNAVAILABLE','Request lease changed. Recover using the same key.',true);});
  return out;
 });
 inFlight.set(mapKey,work);try{return (await work).clone();}finally{inFlight.delete(mapKey);}
});}
