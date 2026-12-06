import {requireSession,rateLimit} from '@/src/server/auth';
import {handle,ok,ApiError} from '@/src/server/errors';
import {isAddress,getAddress} from 'viem';
import {accountActor} from '@/src/server/mutation';
import {inspectSupplier} from '@/src/server/suppliers';
export const runtime='nodejs';export const dynamic='force-dynamic';
export async function GET(req:Request){return handle(async rid=>{
 const session=requireSession(req);rateLimit('supplier-discovery:'+session.id,8);
 const name=new URL(req.url).searchParams.get('name');if(!name)throw new ApiError('INVALID_SCHEMA','ENS name required.');
 const raw=new URL(req.url).searchParams.get("account");
 if(raw&&!isAddress(raw))throw new ApiError("INVALID_SCHEMA","Invalid account.");
 const account=raw?getAddress(raw):undefined;if(account)await accountActor(account,session.address);
 return ok(await inspectSupplier(name,account),200,rid);
});}
