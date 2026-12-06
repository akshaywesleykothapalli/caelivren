import {mutation} from '@/src/server/mutation';
import {handle,ok,body,ApiError} from '@/src/server/errors';
export const runtime='nodejs';export const dynamic='force-dynamic';
import {discover} from '@/src/server/plans';
import {toWire} from '@/src/server/codec';
import type {Hex} from 'viem';
let running=0;
export async function POST(req:Request,{params}:{params:Promise<{intentId:string}>}){return mutation(req,async (_session,input,key,rid)=>{const {intentId}=await params;const b=input as {supplierName?:unknown;amountIn?:unknown;maxCandidates?:unknown};
 if(typeof b.supplierName!=='string'||!/^[a-z0-9-]+(\.[a-z0-9-]+)*\.eth$/.test(b.supplierName)||b.supplierName.length>255)throw new ApiError('INVALID_SCHEMA','supplierName must be a lowercase .eth name.');
 if(b.amountIn!==undefined&&(typeof b.amountIn!=='string'||!/^\d{1,30}$/.test(b.amountIn)))throw new ApiError('INVALID_SCHEMA','amountIn must be a decimal string.');
 if(b.maxCandidates!==undefined&&(!Number.isInteger(b.maxCandidates)||(b.maxCandidates as number)<1||(b.maxCandidates as number)>12))throw new ApiError('OUT_OF_BOUNDS','maxCandidates must be 1-12.');
 if(running>=2)throw new ApiError('RATE_LIMIT','Discovery already running; retry shortly.',true);
 running++;try{return ok(toWire(await discover(intentId as Hex,{supplierName:b.supplierName,amountIn:b.amountIn?BigInt(b.amountIn as string):undefined,maxCandidates:b.maxCandidates as number|undefined},rid)) as Record<string,unknown>,200,rid);}finally{running--;}});}
