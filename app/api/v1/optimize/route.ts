import {requireSession,rateLimit} from '@/src/server/auth';
import {handle,ok,ApiError} from '@/src/server/errors';
import {optimize} from '@/src/server/optimization';
export const runtime='nodejs';export const dynamic='force-dynamic';
export async function GET(req:Request){return handle(async rid=>{const s=requireSession(req);rateLimit('optimization:'+s.id,4);const p=new URL(req.url).searchParams;const minimum=p.get('minimum'),maximum=p.get('maximum'),floor=p.get('floor');if(!minimum||!maximum||!floor)throw new ApiError('INVALID_SCHEMA','Enter minimum, maximum and floor.');return ok(await optimize({minimum,maximum,floor}),200,rid);});}
