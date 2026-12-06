import {mutation} from '@/src/server/mutation';
import {handle,ok,ApiError} from '@/src/server/errors';
export const runtime='nodejs';export const dynamic='force-dynamic';
import {prepareCancel} from '@/src/server/plans';
import type {Hex} from 'viem';
/** POST: cancellation calldata for the governed account (docs/08). 202; the chain cancellation is still required. */
export async function POST(req:Request,{params}:{params:Promise<{intentId:string}>}){return mutation(req,async (_session,input,key,rid)=>{const {intentId}=await params;
 if(!/^0x[0-9a-fA-F]{64}$/.test(intentId))throw new ApiError('INVALID_SCHEMA','intentId must be bytes32 hex.');
 return ok(await prepareCancel(intentId as Hex,key,rid),202,rid);});}
