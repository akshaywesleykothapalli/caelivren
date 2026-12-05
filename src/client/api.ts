/** Browser client for /api/v1. Unwraps the envelope; errors keep their stable code. Revives uint fields to bigint. */
import {fromWire} from '../server/codec';
export class ApiFailure extends Error{constructor(public code:string,message:string,public retryable:boolean,public detail?:unknown){super(`${code}: ${message}`);}}
export async function api<T>(path:string,init:{method?:'GET'|'POST';body?:unknown;idempotencyKey?:string}={}):Promise<T>{
 const headers:Record<string,string>={accept:'application/json'};
 if(init.body!==undefined)headers['content-type']='application/json';
 if(init.idempotencyKey)headers['idempotency-key']=init.idempotencyKey;
 const r=await fetch(`/api/v1${path}`,{method:init.method??'GET',headers,cache:'no-store',body:init.body===undefined?undefined:JSON.stringify(init.body,(_k,v)=>typeof v==='bigint'?v.toString():v)});
 let j:{error?:{code:string;message:string;retryable:boolean;detail?:unknown}}&Record<string,unknown>;
 try{j=await r.json();}catch{throw new ApiFailure('INTERNAL',`HTTP ${r.status} without a JSON body`,true);}
 if(!r.ok||j.error)throw new ApiFailure(j.error?.code??'INTERNAL',j.error?.message??`HTTP ${r.status}`,j.error?.retryable??false,j.error?.detail);
 return fromWire<T>(j);
}
export const KIND_LABEL=['','Treasury: raise max input','Supplier: accept output asset','Security: allow pool fee'] as const;
