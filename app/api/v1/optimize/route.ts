import {requireSession,rateLimit} from '@/src/server/auth';
import {handle,ok,ApiError} from '@/src/server/errors';
import {isAddress,getAddress} from 'viem';
import {accountActor} from '@/src/server/mutation';
import {optimize} from '@/src/server/optimization';
export const runtime='nodejs';export const dynamic='force-dynamic';
export async function GET(req:Request){return handle(async rid=>{const s=requireSession(req);rateLimit('optimization:'+s.id,4);const p=new URL(req.url).searchParams;const minimum=p.get('minimum'),maximum=p.get('maximum'),floor=p.get('floor');if(!minimum||!maximum||!floor)throw new ApiError('INVALID_SCHEMA','Enter minimum, maximum and floor.');const raw=p.get("account");if(raw&&!isAddress(raw))throw new ApiError("INVALID_SCHEMA","Invalid account");const account=raw?getAddress(raw):undefined;if(account)await accountActor(account,s.address);return ok(await optimize({minimum,maximum,floor,account,supplierName:p.get("supplier")??undefined}),200,rid);});}
