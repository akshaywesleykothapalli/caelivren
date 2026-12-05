import {handle,ok,body,ApiError} from '@/src/server/errors';
export const runtime='nodejs';export const dynamic='force-dynamic';
import {auditTrail} from '@/src/server/plans';
export async function GET(_r:Request,{params}:{params:Promise<{intentId:string}>}){return handle(async rid=>{const {intentId}=await params;if(!/^0x[0-9a-fA-F]{64}$/.test(intentId))throw new ApiError('INVALID_SCHEMA','intentId must be bytes32 hex.');return ok({entries:auditTrail({intentId})},200,rid);});}
