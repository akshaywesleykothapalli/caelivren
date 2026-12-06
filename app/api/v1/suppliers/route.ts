import {requireSession,rateLimit} from '@/src/server/auth';
import {handle,ok,ApiError} from '@/src/server/errors';
import {inspectSupplier} from '@/src/server/suppliers';
export const runtime='nodejs';export const dynamic='force-dynamic';
export async function GET(req:Request){return handle(async rid=>{
 const session=requireSession(req);rateLimit('supplier-discovery:'+session.id,8);
 const name=new URL(req.url).searchParams.get('name');if(!name)throw new ApiError('INVALID_SCHEMA','ENS name required.');
 return ok(await inspectSupplier(name),200,rid);
});}
