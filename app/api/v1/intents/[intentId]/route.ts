import {handle,ok,body,ApiError} from '@/src/server/errors';
export const runtime='nodejs';export const dynamic='force-dynamic';
import {getIntent} from '@/src/server/intents';
import {toWire} from '@/src/server/codec';
import {getDb} from '@/src/server/db';
import type {Hex} from 'viem';
export async function GET(_r:Request,{params}:{params:Promise<{intentId:string}>}){return handle(async rid=>{const {intentId}=await params;const i=await getIntent(intentId as Hex);
 const plans=getDb().prepare(`SELECT plan_hash AS planHash,status,discovery_snapshot_id AS snapshotId,json_extract(envelope_json,'$.title') AS title,json_extract(envelope_json,'$.paretoStatus') AS paretoStatus,created_at AS createdAt,updated_at AS updatedAt FROM plans WHERE intent_id=? ORDER BY created_at DESC LIMIT 100`).all(i.intentId);
 const operations=getDb().prepare('SELECT o.operation_id AS operationId,o.plan_hash AS planHash,o.status,o.tx_hash AS txHash,o.created_at AS createdAt,o.updated_at AS updatedAt FROM operations o JOIN plans p ON p.plan_hash=o.plan_hash WHERE p.intent_id=? ORDER BY o.created_at DESC LIMIT 100').all(i.intentId);
 return ok({intent:toWire(i),plans,operations},200,rid);});}
