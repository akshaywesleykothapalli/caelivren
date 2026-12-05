import {handle,ok,body,ApiError} from '@/src/server/errors';
export const runtime='nodejs';export const dynamic='force-dynamic';
import {prepareSettle} from '@/src/server/plans';
import type {Hex} from 'viem';
export async function POST(req:Request,{params}:{params:Promise<{planHash:string}>}){return handle(async rid=>{const {planHash}=await params;const key=req.headers.get('Idempotency-Key')??'';
 if(!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(key))throw new ApiError('INVALID_SCHEMA','Idempotency-Key header (UUID) is required.');
 return ok(await prepareSettle(planHash as Hex,key,rid),202,rid);});}
