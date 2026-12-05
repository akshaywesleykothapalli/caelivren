/** Stable error envelope (docs/08). Messages carry no secrets, private endpoints or stack traces. */
import {NextResponse} from 'next/server';
import {randomUUID} from 'node:crypto';
export type Code='INVALID_SCHEMA'|'OUT_OF_BOUNDS'|'AUTH_REQUIRED'|'AUTHORITY_MISMATCH'|'NOT_FOUND'|'PLAN_MISMATCH'|'POLICY_STALE'|'ALREADY_SETTLED'|'NONCE_CONFLICT'|'EXPIRED'|'HARD_CONSTRAINT'|'CONSENT_MISSING'|'QUOTE_UNAVAILABLE'|'RATE_LIMIT'|'RPC_UNAVAILABLE'|'GOVERNANCE_UNAVAILABLE'|'IDEMPOTENCY_CONFLICT'|'INTERNAL';
const STATUS:Record<Code,number>={INVALID_SCHEMA:400,OUT_OF_BOUNDS:400,AUTH_REQUIRED:401,AUTHORITY_MISMATCH:403,NOT_FOUND:404,PLAN_MISMATCH:409,POLICY_STALE:409,ALREADY_SETTLED:409,NONCE_CONFLICT:409,IDEMPOTENCY_CONFLICT:409,EXPIRED:410,HARD_CONSTRAINT:422,CONSENT_MISSING:422,QUOTE_UNAVAILABLE:422,RATE_LIMIT:429,RPC_UNAVAILABLE:503,GOVERNANCE_UNAVAILABLE:503,INTERNAL:500};
export class ApiError extends Error{constructor(public code:Code,message:string,public retryable=false,public detail?:unknown){super(message);}}
export const MODE='live' as const;
export function ok(body:Record<string,unknown>,status=200,requestId:string=randomUUID()){
 return NextResponse.json({mode:MODE,schemaVersion:'CF-1',...body},{status,headers:{'X-Request-ID':requestId}});
}
export function fail(e:unknown,requestId:string=randomUUID()){
 const err=e instanceof ApiError?e:new ApiError('INTERNAL','Unexpected server error.',true);
 if(!(e instanceof ApiError))console.error('[api]',requestId,e);
 return NextResponse.json({mode:MODE,error:{code:err.code,message:err.message,retryable:err.retryable,requestId,...(err.detail!==undefined?{detail:err.detail}:{})}},{status:STATUS[err.code],headers:{'X-Request-ID':requestId}});
}
export async function handle(fn:(rid:string)=>Promise<Response>){const rid:string=randomUUID();try{return await fn(rid);}catch(e){return fail(e,rid);}}
/** Body size cap (128 KiB) and JSON parse. */
export async function body(req:Request):Promise<unknown>{
 const t=await req.text();if(t.length>131072)throw new ApiError('OUT_OF_BOUNDS','Request body exceeds 128 KiB.');
 try{return t?JSON.parse(t):{};}catch{throw new ApiError('INVALID_SCHEMA','Body is not valid JSON.');}
}
