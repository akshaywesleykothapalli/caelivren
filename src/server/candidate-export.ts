/** Public, bounded candidate manifest (FR-04/05/06). No consent signatures or session metadata. */
import type {Hex} from 'viem';
import {getIntent} from './intents';
import {ctx,CHAIN_ID} from './context';
import {getDb} from './db';
import {ApiError} from './errors';
import {fromWire} from './codec';
import {hashPlan} from '../protocol/hashes';
import type {SettlementPlan} from '../protocol/types';
export async function exportCandidates(intentId:Hex,limit=25,cursor?:string){
 if(!Number.isInteger(limit)||limit<1||limit>100)throw new ApiError('OUT_OF_BOUNDS','limit must be 1–100.');
 let after:[string,string]|undefined;
 if(cursor)try{if(cursor.length>256)throw 0;const c=JSON.parse(Buffer.from(cursor,'base64url').toString('utf8'));if(!Array.isArray(c)||c.length!==2||typeof c[0]!=='string'||!Number.isFinite(Date.parse(c[0]))||!/^0x[0-9a-f]{64}$/.test(c[1]))throw 0;after=c as [string,string];}catch{throw new ApiError('INVALID_SCHEMA','Invalid candidate cursor.');}
 const intent=await getIntent(intentId),c=ctx();
 const rows=getDb().prepare(`SELECT p.*,d.manifest_json,d.ens_evidence_json,d.failures_json,d.complete,d.solver_version FROM plans p JOIN discovery_snapshots d ON d.snapshot_id=p.discovery_snapshot_id WHERE p.chain_id=? AND p.executor=? AND p.intent_id=?${after?' AND (p.created_at<? OR (p.created_at=? AND p.plan_hash<?))':''} ORDER BY p.created_at DESC,p.plan_hash DESC LIMIT ?`).all(String(CHAIN_ID),c.executor.toLowerCase(),intent.intentId,...(after?[after[0],after[0],after[1]]:[]),limit+1) as Record<string,string|number>[];
 const page=rows.slice(0,limit),last=page.at(-1);
 const candidates=page.map(row=>{const envelope=JSON.parse(String(row.envelope_json));if(hashPlan(fromWire<SettlementPlan>(envelope.plan),CHAIN_ID,c.executor)!==row.plan_hash)throw new ApiError('PLAN_MISMATCH','Stored candidate does not hash to its key.');return {planHash:row.plan_hash,status:row.status,createdAt:row.created_at,envelope,diagnosis:JSON.parse(String(row.diagnosis_json)),discovery:{snapshotId:row.discovery_snapshot_id,solverVersion:row.solver_version,complete:!!row.complete,manifest:JSON.parse(String(row.manifest_json)),ens:JSON.parse(String(row.ens_evidence_json)),failures:JSON.parse(String(row.failures_json))}};});
 return {specVersion:'CF-1',chainId:CHAIN_ID,executor:c.executor,intentId:intent.intentId,hardConstraints:intent.hard,scope:{bounded:true,globalOptimality:false,ranking:['required authority count','input amount in the same input token'],signatures:'redacted'},candidates,nextCursor:rows.length>limit&&last?Buffer.from(JSON.stringify([last.created_at,last.plan_hash])).toString('base64url'):null};
}
