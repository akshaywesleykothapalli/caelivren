import {handle,ok} from '@/src/server/errors';
import {exportCandidates} from '@/src/server/candidate-export';
import {toWire} from '@/src/server/codec';
import type {Hex} from 'viem';
export const runtime='nodejs';export const dynamic='force-dynamic';
export async function GET(req:Request,{params}:{params:Promise<{intentId:string}>}){return handle(async rid=>{const {intentId}=await params,q=new URL(req.url).searchParams;return ok(toWire(await exportCandidates(intentId as Hex,Number(q.get('limit')??25),q.get('cursor')??undefined)) as Record<string,unknown>,200,rid);});}
