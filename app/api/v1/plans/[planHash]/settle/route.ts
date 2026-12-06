import {mutation} from '@/src/server/mutation';
import {handle,ok,body,ApiError} from '@/src/server/errors';
export const runtime='nodejs';export const dynamic='force-dynamic';
import {prepareSettle} from '@/src/server/plans';
import type {Hex} from 'viem';
export async function POST(req:Request,{params}:{params:Promise<{planHash:string}>}){return mutation(req,async (_session,input,key,rid)=>{const {planHash}=await params;
 return ok(await prepareSettle(planHash as Hex,key,rid),202,rid);});}
