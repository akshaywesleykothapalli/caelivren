import {handle,ok,body,ApiError} from '@/src/server/errors';
export const runtime='nodejs';export const dynamic='force-dynamic';
import {getIntent} from '@/src/server/intents';
import {toWire} from '@/src/server/codec';
import {requireSession} from '@/src/server/auth';
import {accountActor} from '@/src/server/mutation';
import {fromWire} from '@/src/server/codec';
import {ctx,CHAIN_ID} from '@/src/server/context';
import type {Address} from 'viem';
import {reconcilePendingOperations} from '@/src/server/reconcile';
import {getDb} from '@/src/server/db';
import type {Hex} from 'viem';
export async function GET(req:Request,{params}:{params:Promise<{intentId:string}>}){return handle(async rid=>{const {intentId}=await params;
 if(!/^0x[0-9a-fA-F]{64}$/.test(intentId))throw new ApiError('INVALID_SCHEMA','intentId must be bytes32 hex.');
 const cachedDraft=getDb().prepare("SELECT account FROM intents WHERE chain_id=? AND executor=? AND intent_id=? AND status='DRAFT' AND registration_tx IS NULL").get(String(CHAIN_ID),ctx().executor.toLowerCase(),intentId.toLowerCase()) as {account:string}|undefined;
 if(cachedDraft){const s=requireSession(req);await accountActor(cachedDraft.account as Address,s.address);}
 await reconcilePendingOperations();let i;
 try{i=await getIntent(intentId as Hex);}catch(e){
  if(!(e instanceof ApiError)||e.code!=='NOT_FOUND')throw e;
  const draft=getDb().prepare("SELECT * FROM intents WHERE chain_id=? AND executor=? AND intent_id=? AND status='DRAFT' AND registration_tx IS NULL").get(String(CHAIN_ID),ctx().executor.toLowerCase(),intentId.toLowerCase()) as Record<string,string>|undefined;
  if(!draft)throw e;const s=requireSession(req);await accountActor(draft.account as Address,s.address);
  return ok({intent:{intentId:intentId.toLowerCase(),status:'DRAFT',account:draft.account,hard:JSON.parse(draft.hard_constraints_json),hardHash:draft.hard_constraints_hash,registrationTx:null},plans:[],operations:[]},200,rid);
 }
 const plans=getDb().prepare(`SELECT plan_hash AS planHash,status,discovery_snapshot_id AS snapshotId,json_extract(envelope_json,'$.title') AS title,json_extract(envelope_json,'$.paretoStatus') AS paretoStatus,created_at AS createdAt,updated_at AS updatedAt FROM plans WHERE intent_id=? ORDER BY created_at DESC LIMIT 100`).all(i.intentId);
 const operations=getDb().prepare(`SELECT o.operation_id AS operationId,o.route,o.plan_hash AS planHash,o.status,o.tx_hash AS txHash,o.created_at AS createdAt,o.updated_at AS updatedAt,r.detail_json AS detail FROM operations o LEFT JOIN operation_receipts r ON r.operation_id=o.operation_id LEFT JOIN plans p ON p.plan_hash=o.plan_hash WHERE p.intent_id=? OR json_extract(o.response_json,'$.intentId')=? ORDER BY o.created_at DESC LIMIT 100`).all(i.intentId,i.intentId);
 return ok({intent:toWire(i),plans,operations:operations.map(o=>({...o,detail:o.detail?JSON.parse(String(o.detail)):null}))},200,rid);});}
