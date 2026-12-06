import {mutation} from '@/src/server/mutation';
import {handle,ok,body,ApiError} from '@/src/server/errors';
export const runtime='nodejs';export const dynamic='force-dynamic';
import {preflight} from '@/src/server/plans';
import {toWire} from '@/src/server/codec';
import type {Hex} from 'viem';
export async function POST(req:Request,{params}:{params:Promise<{planHash:string}>}){return mutation(req,async (_session,input,key,rid)=>{const {planHash}=await params;const p=await preflight(planHash as Hex);
 return ok({ready:p.ready,result:p.result,code:p.code,missing:toWire(p.missing),checkedBlock:p.checkedBlock.toString(),checkedBlockHash:p.checkedBlockHash,note:'A ready preflight is not a promise: policies, quotes and time are re-checked on-chain at settlement.'},200,rid);});}
