/** Stable error envelope (docs/08). Messages carry no secrets, private endpoints or stack traces. */
import {NextResponse} from 'next/server';
import {evidenceMode} from './mode';
import {randomUUID} from 'node:crypto';
export type Code='INVALID_SCHEMA'|'OUT_OF_BOUNDS'|'AUTH_REQUIRED'|'AUTHORITY_MISMATCH'|'NOT_FOUND'|'PLAN_MISMATCH'|'POLICY_STALE'|'ALREADY_SETTLED'|'NONCE_CONFLICT'|'EXPIRED'|'HARD_CONSTRAINT'|'CONSENT_MISSING'|'QUOTE_UNAVAILABLE'|'RATE_LIMIT'|'RPC_UNAVAILABLE'|'GOVERNANCE_UNAVAILABLE'|'IDEMPOTENCY_CONFLICT'|'INTERNAL';
const STATUS:Record<Code,number>={INVALID_SCHEMA:400,OUT_OF_BOUNDS:400,AUTH_REQUIRED:401,AUTHORITY_MISMATCH:403,NOT_FOUND:404,PLAN_MISMATCH:409,POLICY_STALE:409,ALREADY_SETTLED:409,NONCE_CONFLICT:409,IDEMPOTENCY_CONFLICT:409,EXPIRED:410,HARD_CONSTRAINT:422,CONSENT_MISSING:422,QUOTE_UNAVAILABLE:422,RATE_LIMIT:429,RPC_UNAVAILABLE:503,GOVERNANCE_UNAVAILABLE:503,INTERNAL:500};
export class ApiError extends Error{constructor(public code:Code,message:string,public retryable=false,public detail?:unknown){super(message);}}
export function ok(body:Record<string,unknown>,status=200,requestId:string=randomUUID()){
 return NextResponse.json({mode:evidenceMode(),schemaVersion:'CF-1',...body},{status,headers:{'X-Request-ID':requestId,'Cache-Control':'no-store'}});
}
export function fail(e:unknown,requestId:string=randomUUID()){
 const err=e instanceof ApiError?e:new ApiError('INTERNAL','Unexpected server error.',true);
 if(!(e instanceof ApiError))console.error('[api]',requestId,e);
 const retry=err.code==='RATE_LIMIT'&&err.detail&&typeof err.detail==='object'?(err.detail as {retryAfterSeconds?:number}).retryAfterSeconds:undefined;
 return NextResponse.json({mode:evidenceMode(),error:{code:err.code,message:err.message,retryable:err.retryable,requestId,...(err.detail!==undefined?{detail:err.detail}:{})}},{status:STATUS[err.code],headers:{'X-Request-ID':requestId,'Cache-Control':'no-store',...(retry?{'Retry-After':String(retry)}:{})}});
}
export async function handle(fn:(rid:string)=>Promise<Response>){const rid:string=randomUUID();try{return await fn(rid);}catch(e){return fail(e,rid);}}
/** Body size cap (128 KiB) and JSON parse. */
export async function body(req:Request):Promise<unknown>{
 const length=req.headers.get('content-length');if(length&&(!/^\d+$/.test(length)||Number(length)>131072))throw new ApiError('OUT_OF_BOUNDS','Request body exceeds 128 KiB.');
 if(!((req.headers.get('content-type')??'').split(';')[0].trim().toLowerCase()==='application/json'))throw new ApiError('INVALID_SCHEMA','Content-Type application/json is required.');
 const chunks:Uint8Array[]=[];let bytes=0;const reader=req.body?.getReader();
 if(reader)try{for(;;){const r=await reader.read();if(r.done)break;bytes+=r.value.byteLength;if(bytes>131072){await reader.cancel();throw new ApiError('OUT_OF_BOUNDS','Request body exceeds 128 KiB.');}chunks.push(r.value);}}finally{reader.releaseLock();}
 const t=Buffer.concat(chunks).toString('utf8');
 let parsed:unknown;try{parsed=t?JSON.parse(t):{};}catch{throw new ApiError('INVALID_SCHEMA','Body must be valid JSON.');}
 if(!parsed||Array.isArray(parsed)||typeof parsed!=='object')throw new ApiError('INVALID_SCHEMA','Body must be a JSON object.');
 const pending:[unknown,number][]=[[parsed,0]];let nodes=0;
 while(pending.length){const [value,depth]=pending.pop()!;if(depth>32||++nodes>10000)throw new ApiError('OUT_OF_BOUNDS','JSON structure exceeds supported limits.');if(typeof value==='number'&&!Number.isFinite(value))throw new ApiError('INVALID_SCHEMA','JSON numbers must be finite.');if(value&&typeof value==='object')for(const child of Object.values(value))pending.push([child,depth+1]);}
 return parsed;
}
