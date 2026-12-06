import {mutation} from '@/src/server/mutation';
import {handle,ok,ApiError} from '@/src/server/errors';
export const runtime='nodejs';export const dynamic='force-dynamic';
import {prepareBurn} from '@/src/server/plans';
import type {Hex} from 'viem';
/** POST: burnNonce calldata for one stored consent; the authority sends it from its own wallet. 202. */
export async function POST(req:Request,{params}:{params:Promise<{planHash:string;digest:string}>}){return mutation(req,async (_session,input,key,rid)=>{const {planHash,digest}=await params;
 return ok(await prepareBurn(planHash as Hex,digest as Hex,key,rid),202,rid);});}
