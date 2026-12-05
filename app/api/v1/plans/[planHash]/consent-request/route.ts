import {handle,ok,body,ApiError} from '@/src/server/errors';
export const runtime='nodejs';export const dynamic='force-dynamic';
import {consentRequest} from '@/src/server/plans';
import {toWire} from '@/src/server/codec';
import type {Hex} from 'viem';
/** GET ?atom=<index>: the exact EIP-712 payload for one required exception. The server never signs. */
export async function GET(req:Request,{params}:{params:Promise<{planHash:string}>}){return handle(async rid=>{const {planHash}=await params;const i=Number(new URL(req.url).searchParams.get('atom')??'0');if(!Number.isInteger(i)||i<0||i>7)throw new ApiError('INVALID_SCHEMA','atom must be 0-7.');
 return ok({typedData:toWire(await consentRequest(planHash as Hex,i))},200,rid);});}
