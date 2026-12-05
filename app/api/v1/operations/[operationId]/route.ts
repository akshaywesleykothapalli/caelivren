import {handle,ok,body,ApiError} from '@/src/server/errors';
export const runtime='nodejs';export const dynamic='force-dynamic';
import {getOperation} from '@/src/server/plans';
import {toWire} from '@/src/server/codec';
export async function GET(_r:Request,{params}:{params:Promise<{operationId:string}>}){return handle(async rid=>{const {operationId}=await params;return ok(toWire(await getOperation(operationId)) as Record<string,unknown>,200,rid);});}
