import {handle,ok,body,ApiError} from '@/src/server/errors';
export const runtime='nodejs';export const dynamic='force-dynamic';
import {ctx,rpc,CHAIN_ID} from '@/src/server/context';
import {getDb,SCHEMA_VERSION} from '@/src/server/db';
export async function GET(){return handle(async rid=>{const c=ctx();getDb();const b=await rpc(()=>c.pc.getBlock());const age=Math.floor(Date.now()/1000)-Number(b.timestamp);
 if(age>120)throw new ApiError('RPC_UNAVAILABLE',`Latest block is ${age}s old.`,true);
 return ok({status:'ok',chainId:CHAIN_ID,executor:c.executor,registry:c.registry,block:b.number!.toString(),blockAgeSeconds:age,db:SCHEMA_VERSION},200,rid);});}
