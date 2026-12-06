/** F5: durable, bounded, read-only chain recovery. No wallet or submission capability.
 * Confirmations default to Ethereum's finalized tag. An explicit depth override is for local rehearsals;
 * API evidence names that weaker policy. Reorgs invalidate affected artifacts and never resend anything. */
import {randomUUID} from 'node:crypto';
import {decodeEventLog,TransactionReceiptNotFoundError,type Hex,type TransactionReceipt} from 'viem';
import {ctx,rpc,CHAIN_ID} from './context';
import {getDb,now,tx} from './db';
import {stringify} from './codec';
import {ApiError} from './errors';
import {decodeExecutorCall} from './executor-call';
import {hashHard} from '../protocol/hashes';
import type {HardConstraints} from '../protocol/types';

const lc=(s:string)=>s.toLowerCase();
const names=new Set(['IntentRegistered','IntentSettled','IntentCancelled','DeltaConsumed','NonceBurned']);
type Event={txHash:Hex;logIndex:number;blockNumber:bigint;blockHash:Hex;name:string;args:Record<string,unknown>;hard?:HardConstraints};
type Cursor={indexed_through:string;block_hash:string};
type Op=Record<string,string|null>;
export type SyncResult={indexedThrough:bigint;target:bigint;head:bigint;ready:boolean;finality:'finalized'|'confirmations';confirmations:number|null;reorg:boolean};
let running:Promise<SyncResult>|null=null;
function scope(){return [String(CHAIN_ID),lc(ctx().executor)] as const;}
function cursor(){return getDb().prepare('SELECT indexed_through,block_hash FROM chain_sync WHERE chain_id=? AND executor=?').get(...scope()) as Cursor|undefined;}
const same=(a:Cursor|undefined,b:Cursor|undefined)=>a?.indexed_through===b?.indexed_through&&a?.block_hash===b?.block_hash;
function audit(category:string,data:unknown,intentId?:string,planHash?:string){getDb().prepare('INSERT INTO audit_entries VALUES(?,NULL,?,?,?,?,?)').run(randomUUID(),intentId??null,planHash??null,category,stringify(data),now());}
export function confirmationDepth():number|null{
 const v=process.env.CAELIVREN_CONFIRMATIONS;
 if(v===undefined||v==='')return null;
 if(!/^[1-9]\d*$/.test(v)||Number(v)>1024)throw new ApiError('GOVERNANCE_UNAVAILABLE','CAELIVREN_CONFIRMATIONS must be an integer from 1 to 1024.');
 return Number(v);
}
function decodeStored(row:Record<string,string>):Event{return {txHash:row.tx_hash as Hex,logIndex:Number(row.log_index),blockNumber:BigInt(row.block_number),blockHash:row.block_hash as Hex,name:row.event_name,args:JSON.parse(row.decoded_json)};}
function eventFor(op:Op,e:Event){
 const r=JSON.parse(op.response_json!) as Record<string,unknown>,a=e.args;
 if(op.route==='settle')return e.name==='IntentSettled'&&lc(String(a.planHash))===op.plan_hash;
 if(op.route==='cancel')return e.name==='IntentCancelled'&&lc(String(a.intentId))===lc(String(r.intentId));
 if(op.route==='burn'){const args=r.args as [string,string];return e.name==='NonceBurned'&&lc(String(a.policyId))===lc(args[0])&&lc(String(a.authority))===lc(String(r.from))&&String(a.nonce)===args[1];}
 return false;
}
function intentOf(op:Op){return op.plan_hash?(getDb().prepare('SELECT intent_id FROM plans WHERE plan_hash=?').get(op.plan_hash) as {intent_id:string}|undefined)?.intent_id:JSON.parse(op.response_json!).intentId as string|undefined;}
function canonicalEvents(txHash:string){
 const rows=getDb().prepare('SELECT * FROM chain_events WHERE chain_id=? AND contract_address=? AND canonical=1 AND tx_hash=? ORDER BY log_index').all(...scope(),lc(txHash)) as Record<string,string>[];
 return rows.map(decodeStored);
}
function matchingEvent(op:Op):Event|undefined{
 const r=JSON.parse(op.response_json!),params:unknown[]=[];let condition:string;
 if(op.route==='settle'){condition="event_name='IntentSettled' AND lower(json_extract(decoded_json,'$.planHash'))=?";params.push(op.plan_hash);}
 else if(op.route==='cancel'){condition="event_name='IntentCancelled' AND lower(json_extract(decoded_json,'$.intentId'))=?";params.push(lc(r.intentId));}
 else{condition="event_name='NonceBurned' AND lower(json_extract(decoded_json,'$.policyId'))=? AND lower(json_extract(decoded_json,'$.authority'))=? AND json_extract(decoded_json,'$.nonce')=?";params.push(lc(r.args[0]),lc(r.from),r.args[1]);}
 if(op.tx_hash){condition+=' AND tx_hash=?';params.push(lc(op.tx_hash));}
 const row=getDb().prepare('SELECT * FROM chain_events WHERE chain_id=? AND contract_address=? AND canonical=1 AND '+condition+' ORDER BY CAST(block_number AS INTEGER) DESC LIMIT 1').get(...scope(),...params as string[]) as Record<string,string>|undefined;
 return row?decodeStored(row):undefined;
}
function updateOperation(op:Op,status:string,detail:Record<string,unknown>,hash=op.tx_hash){
 const db=getDb(),old=db.prepare('SELECT detail_json FROM operation_receipts WHERE operation_id=?').get(op.operation_id!) as {detail_json:string}|undefined;
 const text=stringify(detail);
 if(status===op.status&&hash===op.tx_hash&&old?.detail_json===text)return;
 db.prepare('UPDATE operations SET status=?,tx_hash=?,updated_at=? WHERE operation_id=?').run(status,hash,now(),op.operation_id!);
 if(detail.blockNumber!==undefined&&detail.blockHash){db.prepare('INSERT INTO operation_receipts VALUES(?,?,?,?) ON CONFLICT(operation_id) DO UPDATE SET block_number=excluded.block_number,block_hash=excluded.block_hash,detail_json=excluded.detail_json').run(op.operation_id!,String(detail.blockNumber),String(detail.blockHash),text);}
 else db.prepare('INSERT INTO operation_receipts VALUES(?,NULL,NULL,?) ON CONFLICT(operation_id) DO UPDATE SET block_number=NULL,block_hash=NULL,detail_json=excluded.detail_json').run(op.operation_id!,text);
 if(status!==op.status||hash!==op.tx_hash)audit('operation',{operationId:op.operation_id,route:op.route,status,txHash:hash,detail},intentOf(op),op.plan_hash??undefined);
}
/** Bind even PREPARED operations: a browser may close after submitting, before recording the hash. */
function recoverOperations(policy:SyncResult){
 const ops=getDb().prepare(`SELECT o.* FROM operations o WHERE route IN ('settle','cancel','burn') AND status<>'CONFIRMED' AND EXISTS (
  SELECT 1 FROM chain_events e WHERE e.chain_id=? AND e.contract_address=? AND e.canonical=1 AND (o.tx_hash IS NULL OR o.tx_hash=e.tx_hash) AND (
   (o.route='settle' AND e.event_name='IntentSettled' AND lower(json_extract(e.decoded_json,'$.planHash'))=o.plan_hash) OR
   (o.route='cancel' AND e.event_name='IntentCancelled' AND lower(json_extract(e.decoded_json,'$.intentId'))=lower(json_extract(o.response_json,'$.intentId'))) OR
   (o.route='burn' AND e.event_name='NonceBurned' AND lower(json_extract(e.decoded_json,'$.policyId'))=lower(json_extract(o.response_json,'$.args[0]')) AND lower(json_extract(e.decoded_json,'$.authority'))=lower(json_extract(o.response_json,'$.from')) AND json_extract(e.decoded_json,'$.nonce')=json_extract(o.response_json,'$.args[1]'))
  )) ORDER BY o.updated_at LIMIT 100`).all(...scope()) as Op[];
 for(const op of ops){const hit=matchingEvent(op);if(!hit)continue;
  updateOperation(op,'CONFIRMED',{blockNumber:hit.blockNumber,blockHash:hit.blockHash,event:hit.name,innerSettled:op.route==='settle',amountOut:hit.args.amountOut,recipient:hit.args.recipient,finality:policy.finality,requiredConfirmations:policy.confirmations,recovered:true},hit.txHash);
 }
}
function affectIntent(id:string,orphaned=false){
 const db=getDb();
 db.prepare(`UPDATE plans SET status=?,updated_at=? WHERE chain_id=? AND executor=? AND intent_id=? AND status<>'HARD_REJECTED'`).run(orphaned?'ORPHANED':'STALE',now(),...scope(),lc(id));
 db.prepare(`UPDATE consents SET status='STALE' WHERE plan_hash IN (SELECT plan_hash FROM plans WHERE chain_id=? AND executor=? AND intent_id=?) AND status IN (${orphaned?"'STORED','CONSUMED'":"'STORED'"})`).run(...scope(),lc(id));
}
function applyEvent(e:Event){
 const db=getDb(),a=e.args;
 if(e.name==='IntentRegistered'){
  const hard=e.hard!;
  db.prepare(`INSERT INTO intents(chain_id,executor,intent_id,account,hard_constraints_hash,hard_constraints_json,status,registration_tx,as_of_block,as_of_block_hash,created_at,updated_at) VALUES(?,?,?,?,?,?,'ACTIVE',?,?,?,?,?) ON CONFLICT(chain_id,executor,intent_id) DO UPDATE SET account=excluded.account,hard_constraints_hash=excluded.hard_constraints_hash,hard_constraints_json=excluded.hard_constraints_json,registration_tx=excluded.registration_tx,status='ACTIVE',settlement_tx=NULL,as_of_block=excluded.as_of_block,as_of_block_hash=excluded.as_of_block_hash,updated_at=excluded.updated_at`)
   .run(...scope(),lc(String(a.intentId)),lc(hard.account),lc(String(a.hardHash)),stringify(hard),e.txHash,String(e.blockNumber),e.blockHash,now(),now());
 }else if(e.name==='IntentSettled'){
  affectIntent(String(a.intentId));
  db.prepare("UPDATE intents SET status='SETTLED',settlement_tx=?,as_of_block=?,as_of_block_hash=?,updated_at=? WHERE chain_id=? AND executor=? AND intent_id=?").run(e.txHash,String(e.blockNumber),e.blockHash,now(),...scope(),lc(String(a.intentId)));
  db.prepare("UPDATE plans SET status='CONFIRMED',updated_at=? WHERE chain_id=? AND executor=? AND plan_hash=?").run(now(),...scope(),lc(String(a.planHash)));
 }else if(e.name==='IntentCancelled'){
  affectIntent(String(a.intentId));
  db.prepare("UPDATE intents SET status='CANCELLED',as_of_block=?,as_of_block_hash=?,updated_at=? WHERE chain_id=? AND executor=? AND intent_id=?").run(String(e.blockNumber),e.blockHash,now(),...scope(),lc(String(a.intentId)));
 }else if(e.name==='DeltaConsumed'){
  db.prepare("UPDATE consents SET status='CONSUMED' WHERE chain_id=? AND executor=? AND delta_digest=?").run(...scope(),lc(String(a.deltaDigest)));
 }else if(e.name==='NonceBurned'){
  db.prepare("UPDATE consents SET status='BURNED' WHERE chain_id=? AND executor=? AND policy_id=? AND authority=? AND nonce=?").run(...scope(),lc(String(a.policyId)),lc(String(a.authority)),String(a.nonce));
 }
 const id=a.intentId?lc(String(a.intentId)):undefined,ph=a.planHash?lc(String(a.planHash)):undefined;
 audit('chain-event',{event:e.name,transactionHash:e.txHash,blockNumber:e.blockNumber,blockHash:e.blockHash,args:a},id,ph);
}
/** Roll back to a verified ancestor. Consent reuse requires fresh review, never automatic restoration. */
function rollback(ancestor:bigint,hash:Hex,expected:Cursor){
 const db=getDb();return tx(()=>{
  if(!same(cursor(),expected))return false;
  const rows=db.prepare('SELECT * FROM chain_events WHERE chain_id=? AND contract_address=? AND canonical=1 AND CAST(block_number AS INTEGER)>?').all(...scope(),ancestor) as Record<string,string>[];
  const affected=new Set<string>();
  for(const row of rows){const e=decodeStored(row),a=e.args;
   if(a.intentId){affected.add(lc(String(a.intentId)));affectIntent(String(a.intentId),true);}
   if(e.name==='NonceBurned'||e.name==='DeltaConsumed')db.prepare("UPDATE consents SET status='STALE' WHERE chain_id=? AND executor=? AND policy_id=? AND authority=? AND nonce=?").run(...scope(),lc(String(a.policyId)),lc(String(a.authority)),String(a.nonce));
  }
  const ops=db.prepare(`SELECT o.* FROM operations o LEFT JOIN operation_receipts r ON r.operation_id=o.operation_id WHERE CAST(r.block_number AS INTEGER)>? OR o.tx_hash IN (SELECT tx_hash FROM chain_events WHERE chain_id=? AND contract_address=? AND canonical=1 AND CAST(block_number AS INTEGER)>?)`).all(ancestor,...scope(),ancestor) as Op[];
  for(const op of ops)updateOperation(op,'ORPHANED',{reason:'Canonical block changed; fresh review required. No transaction was resubmitted.'});
  db.prepare('UPDATE chain_events SET canonical=0 WHERE chain_id=? AND contract_address=? AND CAST(block_number AS INTEGER)>?').run(...scope(),ancestor);
  for(const id of affected){
   const remaining=(db.prepare("SELECT * FROM chain_events WHERE chain_id=? AND contract_address=? AND canonical=1 AND lower(json_extract(decoded_json,'$.intentId'))=? ORDER BY CAST(block_number AS INTEGER),log_index").all(...scope(),id) as Record<string,string>[]).map(decodeStored),registered=remaining.find(e=>e.name==='IntentRegistered'),terminal=remaining.findLast(e=>e.name==='IntentSettled'||e.name==='IntentCancelled');
   db.prepare('UPDATE intents SET status=?,registration_tx=?,settlement_tx=?,as_of_block=?,as_of_block_hash=?,updated_at=? WHERE chain_id=? AND executor=? AND intent_id=?').run(!registered?'DRAFT':terminal?.name==='IntentSettled'?'SETTLED':terminal?.name==='IntentCancelled'?'CANCELLED':'ACTIVE',registered?.txHash??null,terminal?.name==='IntentSettled'?terminal.txHash:null,String(ancestor),hash,now(),...scope(),id);
  }
  db.prepare('DELETE FROM chain_checkpoints WHERE chain_id=? AND executor=? AND CAST(block_number AS INTEGER)>?').run(...scope(),ancestor);
  db.prepare('UPDATE chain_sync SET indexed_through=?,block_hash=?,updated_at=? WHERE chain_id=? AND executor=?').run(String(ancestor),hash,now(),...scope());
  audit('chain-reorg',{previousBlock:expected.indexed_through,ancestor,blockHash:hash,invalidatedEvents:rows.length});
  return true;
 });
}
async function sync(maxChunks:number):Promise<SyncResult>{
 const c=ctx(),db=getDb(),depth=confirmationDepth();
 if(await rpc(()=>c.pc.getChainId())!==CHAIN_ID)throw new ApiError('RPC_UNAVAILABLE','RPC chain differs from the configured deployment.',true);
 const head=await rpc(()=>c.pc.getBlock({blockTag:'latest'}));
 const target=depth===null?await rpc(()=>c.pc.getBlock({blockTag:'finalized'})):await rpc(()=>c.pc.getBlock({blockNumber:head.number!>=BigInt(depth-1)?head.number!-BigInt(depth-1):0n}));
 const result:SyncResult={indexedThrough:c.deployBlock-1n,target:target.number!,head:head.number!,ready:false,finality:depth===null?'finalized':'confirmations',confirmations:depth,reorg:false};
 if(target.number!>head.number!)throw new ApiError('RPC_UNAVAILABLE','RPC returned an inconsistent finalized head.',true);
 if(!cursor()){
  const anchor=await rpc(()=>c.pc.getBlock({blockNumber:c.deployBlock-1n}));
  tx(()=>{db.prepare('INSERT OR IGNORE INTO chain_sync VALUES(?,?,?,?,?)').run(...scope(),String(anchor.number),anchor.hash!,now());db.prepare('INSERT OR IGNORE INTO chain_checkpoints VALUES(?,?,?,?,?)').run(...scope(),String(anchor.number),anchor.hash!,anchor.parentHash);});
 }
 let cur=cursor()!;
 const storedHeight=BigInt(cur.indexed_through);
 const current=storedHeight>head.number!?null:await rpc(()=>c.pc.getBlock({blockNumber:storedHeight}));
 if(!current||lc(current.hash!)!==lc(cur.block_hash)){
  const checkpoints=db.prepare('SELECT * FROM chain_checkpoints WHERE chain_id=? AND executor=? ORDER BY CAST(block_number AS INTEGER) DESC').all(...scope()) as Record<string,string>[];
  let ancestor=c.deployBlock-1n,ancestorHash:Hex|undefined;
  for(const cp of checkpoints){const n=BigInt(cp.block_number);if(n>head.number!)continue;const b=await rpc(()=>c.pc.getBlock({blockNumber:n}));if(lc(b.hash!)===lc(cp.block_hash)){ancestor=n;ancestorHash=b.hash!;break;}}
  if(!ancestorHash)ancestorHash=(await rpc(()=>c.pc.getBlock({blockNumber:ancestor}))).hash!;
  rollback(ancestor,ancestorHash,cur);result.reorg=true;cur=cursor()!;
 }
 if(BigInt(cur.indexed_through)>target.number!&&BigInt(cur.indexed_through)>=c.deployBlock)throw new ApiError('RPC_UNAVAILABLE','RPC finality moved behind the indexed checkpoint. Retry with a consistent provider.',true);
 for(let batch=0;batch<maxChunks&&BigInt(cur.indexed_through)<target.number!;batch++){
  const from=BigInt(cur.indexed_through)+1n,to=from+255n<target.number!?from+255n:target.number!;
  const [first,last,logs]=await Promise.all([rpc(()=>c.pc.getBlock({blockNumber:from})),rpc(()=>c.pc.getBlock({blockNumber:to})),rpc(()=>c.pc.getLogs({address:c.executor,fromBlock:from,toBlock:to}))]);
  if(to===target.number&&last.hash!==target.hash)throw new ApiError('RPC_UNAVAILABLE','Finalized tag disagrees with the canonical block at that height.',true);
  if(lc(first.parentHash)!==lc(cur.block_hash))throw new ApiError('RPC_UNAVAILABLE','Chain changed during indexing; retry without submitting.',true);
  const headers=new Map<bigint,typeof last>([[to,last]]),events:Event[]=[];
  for(const l of logs){
   if(l.removed||l.blockNumber===null||!l.blockHash||!l.transactionHash||l.logIndex===null||lc(l.address)!==lc(c.executor))throw new ApiError('RPC_UNAVAILABLE','RPC supplied an incomplete or removed executor log.',true);
   if(l.blockNumber<from||l.blockNumber>to)throw new ApiError('RPC_UNAVAILABLE','RPC log is outside the requested range.',true);
   let d:{eventName:string;args:Record<string,unknown>};try{d=decodeEventLog({abi:c.executorAbi,data:l.data,topics:l.topics}) as unknown as typeof d;}catch{throw new ApiError('RPC_UNAVAILABLE','Executor event could not be decoded with the deployed ABI.',true);}
   if(!names.has(d.eventName))continue;
   const header=headers.get(l.blockNumber)??await rpc(()=>c.pc.getBlock({blockNumber:l.blockNumber!}));headers.set(l.blockNumber,header);
   if(lc(header.hash!)!==lc(l.blockHash))throw new ApiError('RPC_UNAVAILABLE','RPC log blockHash is not canonical.',true);
   const e:Event={txHash:l.transactionHash,logIndex:l.logIndex,blockNumber:l.blockNumber,blockHash:l.blockHash,name:d.eventName,args:d.args as Record<string,unknown>};
   if(e.name==='IntentRegistered'){
    const t=await rpc(()=>c.pc.getTransaction({hash:e.txHash})),call=decodeExecutorCall(t.to,t.input,c.executor,c.executorAbi);
    if(call.functionName!=='registerIntent')throw new ApiError('PLAN_MISMATCH','Registration event does not match its transaction.');
    const hard=call.args![0] as HardConstraints;
    if(lc(hashHard(hard))!==lc(String(e.args.hardHash))||lc(hard.account)!==lc(String(e.args.account)))throw new ApiError('PLAN_MISMATCH','Registered bounds hash or account differs from the event.');
    e.hard=hard;
   }
   events.push(e);
  }
  events.sort((a,b)=>a.blockNumber===b.blockNumber?a.logIndex-b.logIndex:a.blockNumber<b.blockNumber?-1:1);
  if((await rpc(()=>c.pc.getBlock({blockNumber:to}))).hash!==last.hash)throw new ApiError('RPC_UNAVAILABLE','Chain changed while reading the event batch.',true);
  tx(()=>{
   if(!same(cursor(),cur))return;
   for(const e of events){const old=db.prepare('SELECT block_hash,canonical FROM chain_events WHERE chain_id=? AND tx_hash=? AND log_index=?').get(String(CHAIN_ID),lc(e.txHash),e.logIndex) as {block_hash:string;canonical:number}|undefined;
    if(old?.canonical===1&&lc(old.block_hash)===lc(e.blockHash))continue;
    db.prepare('INSERT INTO chain_events VALUES(?,?,?,?,?,?,1,?,?) ON CONFLICT(chain_id,tx_hash,log_index) DO UPDATE SET block_number=excluded.block_number,block_hash=excluded.block_hash,contract_address=excluded.contract_address,canonical=1,event_name=excluded.event_name,decoded_json=excluded.decoded_json').run(String(CHAIN_ID),lc(e.txHash),e.logIndex,String(e.blockNumber),e.blockHash,lc(c.executor),e.name,stringify(e.args));
    applyEvent(e);
   }
   for(const h of headers.values())db.prepare('INSERT OR REPLACE INTO chain_checkpoints VALUES(?,?,?,?,?)').run(...scope(),String(h.number),h.hash!,h.parentHash);
   db.prepare('UPDATE chain_sync SET indexed_through=?,block_hash=?,updated_at=? WHERE chain_id=? AND executor=?').run(String(to),last.hash!,now(),...scope());
   recoverOperations(result);
  });
  cur=cursor()!;
 }
 result.indexedThrough=BigInt(cur.indexed_through);result.ready=result.indexedThrough>=target.number!;
 // Recover operations persisted after the corresponding event batch (including after a server restart).
 tx(()=>{
  if(!same(cursor(),cur))throw new ApiError('RPC_UNAVAILABLE','Index changed while completing recovery. Retry.',true);
  recoverOperations(result);
  if(result.ready){
   // Once the confirmation target is past a plan deadline, an unacknowledged tx cannot later settle it.
   const expired=db.prepare("SELECT o.* FROM operations o JOIN plans p ON p.plan_hash=o.plan_hash WHERE p.chain_id=? AND p.executor=? AND o.route='settle' AND o.status='PREPARED' AND o.tx_hash IS NULL AND CAST(json_extract(p.envelope_json,'$.plan.deadline') AS INTEGER)<? LIMIT 100").all(...scope(),target.timestamp) as Op[];
   for(const op of expired)updateOperation(op,'FAILED',{reason:'Plan deadline passed in the confirmed chain without a settlement event. Prepare a fresh plan.'});
  }
 });
 return result;
}
/** Shared in-flight pass per server process; SQLite cursor comparison also prevents double application across workers. */
export async function reconcileChain(maxChunks=8):Promise<SyncResult>{
 if(!Number.isInteger(maxChunks)||maxChunks<1||maxChunks>64)throw new ApiError('OUT_OF_BOUNDS','Indexing pass must contain 1–64 batches.');
 if(running)return running;
 running=sync(maxChunks);try{return await running;}finally{running=null;}
}
export async function requireReconciled(){const result=await reconcileChain();if(!result.ready)throw new ApiError('GOVERNANCE_UNAVAILABLE','Chain recovery is catching up. Retry after the indexer reaches its target.',true);return result;}

/** Receipt reads are never swallowed as "pending" on RPC failure. Recheck previously confirmed receipts too. */
export async function reconcileOperation(operationId:string,policy?:SyncResult){
 const syncState=policy??await requireReconciled(),c=ctx(),db=getDb();
 const expectedCursor=cursor();
 const commit=(op:Op,status:string,detail:Record<string,unknown>)=>tx(()=>{if(!same(cursor(),expectedCursor))throw new ApiError('RPC_UNAVAILABLE','Index changed during receipt verification. Retry.',true);const current=db.prepare('SELECT * FROM operations WHERE operation_id=?').get(operationId) as Op;if(current.tx_hash!==op.tx_hash)throw new ApiError('IDEMPOTENCY_CONFLICT','Operation transaction changed during verification.');updateOperation(current,status,detail);if(status==='ORPHANED'&&current.route==='settle'&&current.plan_hash){db.prepare("UPDATE plans SET status='ORPHANED',updated_at=? WHERE plan_hash=?").run(now(),current.plan_hash);db.prepare("UPDATE consents SET status='STALE' WHERE plan_hash=? AND status IN ('STORED','CONSUMED')").run(current.plan_hash);}});
 let op=db.prepare('SELECT * FROM operations WHERE operation_id=?').get(operationId) as Op|undefined;
 if(!op)throw new ApiError('NOT_FOUND','Unknown operation.');
 if(op.tx_hash){
  let receipt:TransactionReceipt|null;
  try{receipt=await c.pc.getTransactionReceipt({hash:op.tx_hash as Hex});}catch(e){if(e instanceof TransactionReceiptNotFoundError)receipt=null;else throw new ApiError('RPC_UNAVAILABLE','Cannot verify the transaction receipt. No state was assumed.',true);}
  if(!receipt){
   if(matchingEvent(op))throw new ApiError('RPC_UNAVAILABLE','A canonical indexed event exists but its receipt is unavailable. Retry with a consistent provider.',true);
   if(['INCLUDED','CONFIRMED','FAILED'].includes(op.status!)){
    const prior=db.prepare('SELECT block_number,block_hash FROM operation_receipts WHERE operation_id=?').get(operationId) as {block_number:string|null;block_hash:string|null}|undefined;
    if(prior?.block_number&&BigInt(prior.block_number)<=syncState.head){const b=await rpc(()=>c.pc.getBlock({blockNumber:BigInt(prior.block_number!)}));if(b.hash===prior.block_hash)throw new ApiError('RPC_UNAVAILABLE','Previously verified block is still canonical but the receipt is unavailable.',true);}
    commit(op!,'ORPHANED',{reason:'Previously mined receipt is absent from its canonical branch. No transaction was resubmitted.'});
   }
  }else{
   if(lc(receipt.transactionHash)!==lc(op.tx_hash))throw new ApiError('RPC_UNAVAILABLE','RPC receipt hash does not match the requested transaction.',true);
   const block=await rpc(()=>c.pc.getBlock({blockNumber:receipt!.blockNumber}));
   if(lc(block.hash!)!==lc(receipt.blockHash))commit(op!,'ORPHANED',{reason:'Receipt blockHash is not canonical. No transaction was resubmitted.'});
   else{
    const events:Event[]=receipt.logs.filter(l=>lc(l.address)===lc(c.executor)).map(l=>{try{const d=decodeEventLog({abi:c.executorAbi,data:l.data,topics:l.topics}) as unknown as {eventName:string;args:Record<string,unknown>};return {txHash:receipt!.transactionHash,logIndex:l.logIndex!,blockNumber:receipt!.blockNumber,blockHash:receipt!.blockHash,name:d.eventName,args:d.args as Record<string,unknown>};}catch{return null;}}).filter((e):e is Event=>!!e);
    const hit=events.find(e=>eventFor(op!,e)),final=receipt.blockNumber<=syncState.indexedThrough&&receipt.blockNumber<=syncState.target;
    // A finalized receipt must also have an identical indexed canonical event.
    const indexed=hit&&canonicalEvents(receipt.transactionHash).some(e=>e.logIndex===hit.logIndex&&lc(e.blockHash)===lc(receipt!.blockHash)&&eventFor(op!,e));
    if(final&&hit&&!indexed)throw new ApiError('RPC_UNAVAILABLE','Receipt event is missing from the canonical index. No success was assumed.',true);
    const status=final?(receipt.status==='success'&&hit?'CONFIRMED':'FAILED'):'INCLUDED';
    const detail={blockNumber:receipt.blockNumber,blockHash:receipt.blockHash,gasUsed:receipt.gasUsed,receipt:receipt.status,event:hit?.name??null,innerSettled:op.route==='settle'?!!hit:undefined,amountOut:hit?.args.amountOut,recipient:hit?.args.recipient,confirmations:syncState.head>=receipt.blockNumber?syncState.head-receipt.blockNumber+1n:0n,finality:syncState.finality,requiredConfirmations:syncState.confirmations};
    commit(op!,status,detail);
   }
  }
 }
 op=db.prepare('SELECT * FROM operations WHERE operation_id=?').get(operationId) as Op;
 const saved=db.prepare('SELECT detail_json FROM operation_receipts WHERE operation_id=?').get(operationId) as {detail_json:string}|undefined;
 return {operationId,route:op.route,status:op.status,planHash:op.plan_hash,intentId:intentOf(op)??null,txHash:op.tx_hash,detail:saved?JSON.parse(saved.detail_json):{}};
}
export async function reconcilePendingOperations(){
 const policy=await requireReconciled();
 const ops=getDb().prepare("SELECT operation_id FROM operations WHERE tx_hash IS NOT NULL AND status IN ('SUBMITTED','INCLUDED','ORPHANED') ORDER BY updated_at LIMIT 100").all() as {operation_id:string}[];
 for(const op of ops)await reconcileOperation(op.operation_id,policy);
 return {...policy,checkedOperations:ops.length};
}
