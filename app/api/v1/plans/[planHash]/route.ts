import {handle,ok,body,ApiError} from '@/src/server/errors';
export const runtime='nodejs';export const dynamic='force-dynamic';
import {getPlan} from '@/src/server/plans';
import {toWire} from '@/src/server/codec';
import type {Hex} from 'viem';
export async function GET(_r:Request,{params}:{params:Promise<{planHash:string}>}){return handle(async rid=>{const {planHash}=await params;return ok(toWire(await getPlan(planHash as Hex)) as Record<string,unknown>,200,rid);});}
