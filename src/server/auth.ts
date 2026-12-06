/** EIP-4361 EOA sessions. Authentication never grants signing or transaction authority. */
import {createHash,randomBytes,randomUUID,timingSafeEqual} from 'node:crypto';
import {getAddress,recoverMessageAddress,type Address,type Hex} from 'viem';
import {createSiweMessage} from 'viem/siwe';
import {getDb,tx,now} from './db';
import {ApiError,ok,handle,body} from './errors';
import {CHAIN_ID} from './context';
import {isProtectedWallet} from '../wallet/testnet';
export const digest=(s:string)=>createHash('sha256').update(s).digest('hex');
export type Session={id:string;address:Address;chainId:number;expiresAt:string;csrf:string};
const loopback=(u:URL)=>['127.0.0.1','localhost','[::1]'].includes(u.hostname);
export function trustedOrigin(req:Request){
 const configured=process.env.CAELIVREN_ORIGIN;
 let u:URL;try{u=new URL(configured||new URL(req.url).origin);}catch{throw new ApiError('GOVERNANCE_UNAVAILABLE','Configure a valid application origin.');}
 if(u.username||u.password||u.pathname!=='/'||u.search||u.hash||(!configured&&!loopback(u))||(u.protocol!=='https:'&&!(u.protocol==='http:'&&loopback(u))))throw new ApiError('GOVERNANCE_UNAVAILABLE','A fixed HTTPS application origin is required outside loopback.');
 return u.origin;
}
export function assertOrigin(req:Request){
 const origin=trustedOrigin(req);
 if(req.headers.get('origin')!==origin||req.headers.get('sec-fetch-site')==='cross-site')throw new ApiError('AUTHORITY_MISMATCH','Request origin does not match this application.');
 return origin;
}
const cookieName=(origin:string)=>origin.startsWith('https:')?'__Host-caelivren-session':'caelivren-session';
function token(req:Request){const name=cookieName(trustedOrigin(req));const cookies=(req.headers.get('cookie')??'').split(';').map(c=>c.trim()).filter(c=>c.startsWith(name+'='));if(cookies.length!==1)return null;const v=cookies[0].slice(name.length+1);return /^[0-9a-f]{64}$/.test(v)?v:null;}
function cookie(origin:string,value:string,maxAge:number){return `${cookieName(origin)}=${value}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAge}${origin.startsWith('https:')?'; Secure':''}`;}
export function session(req:Request):Session|null{
 const raw=token(req);if(!raw)return null;
 const row=getDb().prepare('SELECT * FROM sessions WHERE session_id_hash=? AND revoked_at IS NULL AND expires_at>? AND audience=?').get(digest(raw),now(),trustedOrigin(req)) as Record<string,string>|undefined;
 if(!row||row.chain_id!==String(CHAIN_ID))return null;
 return {id:digest(raw),address:row.address as Address,chainId:CHAIN_ID,expiresAt:row.expires_at,csrf:digest('csrf:'+raw)};
}
export function requireSession(req:Request){const s=session(req);if(!s)throw new ApiError('AUTH_REQUIRED','Sign in with your separate Sepolia test wallet.');return s;}
export function assertCsrf(req:Request,s:Session){const v=req.headers.get('x-csrf-token')??'';if(!/^[0-9a-f]{64}$/.test(v)||!timingSafeEqual(Buffer.from(v,'hex'),Buffer.from(s.csrf,'hex')))throw new ApiError('AUTHORITY_MISMATCH','CSRF token is missing or invalid.');}
/** Shared SQLite counters; proxy/IP headers are deliberately not trusted. */
export function rateLimit(key:string,max:number,windowSeconds=60){
 const t=Math.floor(Date.now()/1000),bucket=Math.floor(t/windowSeconds)*windowSeconds;
 tx(()=>{const d=getDb();d.prepare('DELETE FROM rate_limits WHERE expires_at<?').run(t);
  d.prepare('INSERT INTO rate_limits VALUES(?,?,1,?) ON CONFLICT(bucket_key,bucket_start) DO UPDATE SET count=count+1').run(key,bucket,bucket+windowSeconds*2);
  const r=d.prepare('SELECT count FROM rate_limits WHERE bucket_key=? AND bucket_start=?').get(key,bucket) as {count:number};
  if(r.count>max)throw new ApiError('RATE_LIMIT','Too many requests. Retry after the indicated delay.',true,{retryAfterSeconds:bucket+windowSeconds-t});
 });
}
export async function challenge(req:Request){return handle(async rid=>{
 const origin=assertOrigin(req);rateLimit('auth:challenge:global',60);const input=await body(req) as {address?:unknown;chainId?:unknown};
 let address:Address;try{address=getAddress(String(input?.address));}catch{throw new ApiError('INVALID_SCHEMA','A valid wallet address is required.');}
 if(isProtectedWallet(address))throw new ApiError('AUTHORITY_MISMATCH','Use a separate test wallet; the protected wallet is blocked.');
 if(String(input.chainId)!==String(CHAIN_ID))throw new ApiError('INVALID_SCHEMA','Ethereum Sepolia is required.');
 rateLimit('auth:challenge:'+address.toLowerCase(),5);
 const nonce=randomBytes(16).toString('hex'),issuedAt=new Date(),expirationTime=new Date(issuedAt.getTime()+300000),id=randomUUID();
 const message=createSiweMessage({scheme:new URL(origin).protocol.slice(0,-1),domain:new URL(origin).host,address,statement:'Sign in to Caelivren. This session cannot sign or submit transactions.',uri:origin,version:'1',chainId:CHAIN_ID,nonce,issuedAt,expirationTime});
 getDb().prepare('DELETE FROM auth_challenges WHERE expires_at<?').run(new Date(Date.now()-86400000).toISOString());
 getDb().prepare('INSERT INTO auth_challenges VALUES(?,?,?,?,?,?,?,NULL)').run(id,address.toLowerCase(),String(CHAIN_ID),origin,digest(nonce),message,expirationTime.toISOString());
 return ok({challengeId:id,message,expiresAt:expirationTime.toISOString()},201,rid);
});}
export async function login(req:Request){return handle(async rid=>{
 const origin=assertOrigin(req);rateLimit('auth:login:global',60);const input=await body(req) as {challengeId?:unknown;signature?:unknown};
 if(typeof input?.challengeId!=='string'||typeof input.signature!=='string'||!/^0x[0-9a-fA-F]{130}$/.test(input.signature))throw new ApiError('INVALID_SCHEMA','A challenge ID and 65-byte EOA signature are required.');
 rateLimit('auth:login:'+input.challengeId,6);
 const row=getDb().prepare('SELECT * FROM auth_challenges WHERE challenge_id=?').get(input.challengeId) as Record<string,string>|undefined;
 if(!row||row.audience!==origin||row.chain_id!==String(CHAIN_ID)||row.consumed_at||row.expires_at<=now())throw new ApiError('AUTH_REQUIRED','Challenge is expired, consumed or belongs to another origin.');
 let recovered:Address;try{recovered=await recoverMessageAddress({message:row.message,signature:input.signature as Hex});}catch{throw new ApiError('AUTH_REQUIRED','Invalid sign-in signature.');}
 if(recovered.toLowerCase()!==row.address)throw new ApiError('AUTHORITY_MISMATCH','Sign-in signature does not match the requested wallet.');
 const raw=randomBytes(32).toString('hex'),sid=digest(raw),expiresAt=new Date(Date.now()+8*3600000).toISOString(),old=token(req);
 tx(()=>{const d=getDb();const changed=d.prepare('UPDATE auth_challenges SET consumed_at=? WHERE challenge_id=? AND consumed_at IS NULL AND expires_at>?').run(now(),input.challengeId as string,now());
  if(changed.changes!==1)throw new ApiError('AUTH_REQUIRED','Challenge has already been consumed.');
  if(old)d.prepare('UPDATE sessions SET revoked_at=? WHERE session_id_hash=?').run(now(),digest(old));
  d.prepare('INSERT INTO sessions(session_id_hash,address,chain_id,created_at,expires_at,revoked_at,audience) VALUES(?,?,?,?,?,NULL,?)').run(sid,row.address,String(CHAIN_ID),now(),expiresAt,origin);
 });
 const out=ok({authenticated:true,address:row.address,chainId:CHAIN_ID,expiresAt,csrfToken:digest('csrf:'+raw)},201,rid);out.headers.set('Set-Cookie',cookie(origin,raw,8*3600));return out;
});}
export async function readSession(req:Request){return handle(async rid=>{const s=session(req);return ok(s?{authenticated:true,address:s.address,chainId:s.chainId,expiresAt:s.expiresAt,csrfToken:s.csrf}:{authenticated:false},200,rid);});}
export async function logout(req:Request){return handle(async rid=>{const origin=assertOrigin(req),s=requireSession(req);assertCsrf(req,s);getDb().prepare('UPDATE sessions SET revoked_at=? WHERE session_id_hash=?').run(now(),s.id);const out=ok({authenticated:false},200,rid);out.headers.set('Set-Cookie',cookie(origin,'',0));return out;});}
