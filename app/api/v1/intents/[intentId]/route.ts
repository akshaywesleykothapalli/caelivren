import {handle,ok,body,ApiError} from '@/src/server/errors';
export const runtime='nodejs';export const dynamic='force-dynamic';
import {getIntent} from '@/src/server/intents';
import {toWire} from '@/src/server/codec';
import {getDb} from '@/src/server/db';
import type {Hex} from 'viem';
export async function GET(_r:Request,{params}:{params:Promise<{intentId:string}>}){return handle(async rid=>{const {intentId}=await params;const i=await getIntent(intentId as Hex);
 const plans=getDb().prepare('SELECT plan_hash,status,updated_at FROM plans WHERE intent_id=? ORDER BY created_at DESC LIMIT 100').all(i.intentId);
 return ok({intent:toWire(i),plans},200,rid);});}
