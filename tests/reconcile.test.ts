import {beforeEach,afterEach,describe,it,expect,vi} from 'vitest';
import {readFileSync,mkdirSync,mkdtempSync,rmSync,existsSync} from 'node:fs';
import {DatabaseSync} from 'node:sqlite';
import {keccak256,encodeFunctionData,encodeEventTopics,encodeAbiParameters,getAbiItem,TransactionReceiptNotFoundError,type Abi,type AbiEvent,type Hex} from 'viem';
import {createFixture,addr} from '../src/protocol/fixtures';
import type {Candidate} from '../src/protocol/types';
import {hashPlan,hashHard,labelHash} from '../src/protocol/hashes';
import {setCtxForTests} from '../src/server/context';
import {getDb,resetDbForTests,closeDb,SCHEMA_VERSION} from '../src/server/db';
import {reconcileChain,reconcileOperation,confirmationDepth,requireReconciled} from '../src/server/reconcile';
import {prepareSettle,markSubmitted,preflight} from '../src/server/plans';
import {getIntent} from '../src/server/intents';
import {prepareIntent} from '../src/server/drafts';
import {exportCandidates} from '../src/server/candidate-export';
import {stringify} from '../src/server/codec';
import {uniswap} from '../src/adapters/bloxchain';
const abi=JSON.parse(readFileSync('out/ConsentExecutor.sol/ConsentExecutor.json','utf8')).abi as Abi;
const f=createFixture(1900000000n) as ReturnType<typeof createFixture>&{rawCandidates:Candidate[]};
const ex=addr(601),id=f.rawCandidates[0].plan.intentId,pid=labelHash('policy'),authority=addr(401),digest=labelHash('delta');
const plan=f.rawCandidates[0].plan,ph=hashPlan(plan,11155111,ex),regTx=labelHash('register');
const header=(n:bigint,branch='a',parentBranch=branch)=>({number:n,hash:labelHash(branch+n),parentHash:labelHash(parentBranch+(n-1n)),timestamp:1900000000n+n});
let head:bigint,final:bigint,blocks:Map<bigint,ReturnType<typeof header>>,logs:ReturnType<typeof log>[],receipts:Map<string,unknown>,temp:string|undefined;
function log(name:string,args:Record<string,unknown>,n=1n,txHash=labelHash(name),index=0){
 const ev=getAbiItem({abi,name}) as AbiEvent,inputs=ev.inputs.filter(i=>!i.indexed);
 return {address:ex,blockNumber:n,blockHash:blocks.get(n)!.hash,transactionHash:txHash,logIndex:index,removed:false,topics:encodeEventTopics({abi,eventName:name,args} as never),data:encodeAbiParameters(inputs,inputs.map(i=>args[i.name!])),_args:args,_name:name};
}
const pc={
 getChainId:vi.fn(async()=>11155111),
 getBlock:vi.fn(async(o:{blockNumber?:bigint;blockTag?:string}={})=>blocks.get(o.blockNumber??(o.blockTag==='finalized'?final:head))!),
 getLogs:vi.fn(async(o:{fromBlock:bigint;toBlock:bigint|string;args?:{intentId?:string}})=>logs.filter(l=>l.blockNumber>=o.fromBlock&&l.blockNumber<=(typeof o.toBlock==='bigint'?o.toBlock:head)&&(!o.args?.intentId||l._args.intentId===o.args.intentId))),
 getTransaction:vi.fn(async()=>({to:ex,input:encodeFunctionData({abi,functionName:'registerIntent',args:[f.hard]})})),
 getTransactionReceipt:vi.fn(async({hash}:{hash:Hex})=>{if(!receipts.has(hash))throw new TransactionReceiptNotFoundError({hash});return receipts.get(hash);}),
 readContract:vi.fn(async()=>1),simulateContract:vi.fn(async()=>({result:undefined}))
};
function seed(){
 const d=getDb();
 d.prepare("INSERT OR IGNORE INTO intents VALUES(?,?,?,?,?,?,'ACTIVE',?,NULL,'1',?,'t','t')").run('11155111',ex,id,f.hard.account,hashHard(f.hard),stringify(f.hard),regTx,blocks.get(1n)!.hash);
 d.prepare("INSERT INTO policy_snapshots VALUES('ps','11155111',?,'root','1',?,'{}','t')").run(addr(602),blocks.get(1n)!.hash);
 d.prepare("INSERT INTO discovery_snapshots VALUES('ds','live','11155111','1',?,'{}','{}','[]',1,'v','t')").run(blocks.get(1n)!.hash);
 const env={plan,quote:f.rawCandidates[0].quote,refs:[{policyId:pid,version:1n},{policyId:pid,version:1n},{policyId:pid,version:1n}],required:[],sourceBlock:1n,sourceBlockHash:blocks.get(1n)!.hash};
 d.prepare("INSERT INTO plans VALUES(?,'11155111',?,?,'ps','ds',?,'{}','READY','t','t')").run(ph,ex,id,stringify(env));
 d.prepare("INSERT INTO consents VALUES(?,'11155111',?,?,?,?,'1','7','{}','0x','STORED','t')").run(digest,ex,ph,pid,authority);
}
function operation(route='settle',status='PREPARED',txHash:string|null=null,name='op',overrides:Record<string,unknown>={}){
 const response={operationId:name,intentId:id,planHash:ph,args:[pid,'7'],from:authority,...overrides};
 getDb().prepare("INSERT INTO operations(operation_id,session_id,route,idempotency_key,request_digest,plan_hash,tx_hash,status,response_json,created_at,updated_at,expires_at) VALUES(?,'local',?,?,?, ?,?,?,?,'t','t','2099-01-01')").run(name,route,name,labelHash('request'),route==='cancel'?null:ph,txHash,status,stringify(response));
}
function settled(n=2n,txHash=labelHash('settle')){return log('IntentSettled',{intentId:id,planHash:ph,account:plan.account,recipient:plan.recipient,tokenIn:plan.tokenIn,tokenOut:plan.tokenOut,amountIn:plan.amountIn,amountOut:1100000n,policyRoot:plan.policyRoot},n,txHash,1);}
function receipt(txHash:Hex,n:bigint,entries:ReturnType<typeof log>[],status='success'){
 const value={transactionHash:txHash,blockNumber:n,blockHash:blocks.get(n)!.hash,status,gasUsed:100n,logs:entries};receipts.set(txHash,value);return value;
}
const row=(table:string,key:string,value:string)=>getDb().prepare(`SELECT * FROM ${table} WHERE ${key}=?`).get(value) as Record<string,string>;
function reorg(from:bigint){for(let n=from;n<=head;n++)blocks.set(n,header(n,'b',n===from?'a':'b'));logs=logs.filter(l=>l.blockNumber<from);}
beforeEach(()=>{
 vi.clearAllMocks();delete process.env.CAELIVREN_CONFIRMATIONS;process.env.CAELIVREN_DB=':memory:';resetDbForTests();
 head=3n;final=3n;blocks=new Map(Array.from({length:1026},(_,i)=>[BigInt(i),header(BigInt(i))]));receipts=new Map();
 logs=[log('IntentRegistered',{intentId:id,account:f.hard.account,hardHash:hashHard(f.hard),deadline:f.hard.deadline},1n,regTx)];
 pc.getBlock.mockImplementation(async(o={})=>blocks.get(o.blockNumber??(o.blockTag==='finalized'?final:head))!);
 pc.getChainId.mockResolvedValue(11155111);pc.getLogs.mockImplementation(async o=>logs.filter(l=>l.blockNumber>=o.fromBlock&&l.blockNumber<=(typeof o.toBlock==='bigint'?o.toBlock:head)&&(!o.args?.intentId||l._args.intentId===o.args.intentId)));
 pc.getTransactionReceipt.mockImplementation(async({hash})=>{if(!receipts.has(hash))throw new TransactionReceiptNotFoundError({hash});return receipts.get(hash);});
 setCtxForTests({pc:pc as never,executor:ex,registry:addr(602),executorAbi:abi,registryAbi:abi,account:f.hard.account,deployBlock:1n,signers:[authority,addr(402),addr(403)],tokenIn:f.hard.tokenIn,tokenOut:plan.tokenOut,uniswap});
});
afterEach(()=>{closeDb();setCtxForTests(null);delete process.env.CAELIVREN_CONFIRMATIONS;delete process.env.CAELIVREN_DB;if(temp){rmSync(temp,{recursive:true,force:true});temp=undefined;}});

describe('F5 durable chain recovery',()=>{
 it('indexes registration bounds, consumes the exact delta and recovers a submission missing its browser acknowledgement',async()=>{
  seed();operation();const e=settled();logs.push(log('DeltaConsumed',{planHash:ph,deltaDigest:digest,policyId:pid,authority,nonce:7n},2n,e.transactionHash),e);
  const r=await reconcileChain();expect(r.finality).toBe('finalized');expect(row('operations','operation_id','op').status).toBe('CONFIRMED');expect(row('operations','operation_id','op').tx_hash).toBe(e.transactionHash);
  expect(row('consents','delta_digest',digest).status).toBe('CONSUMED');expect(row('plans','plan_hash',ph).status).toBe('CONFIRMED');expect(row('intents','intent_id',id).status).toBe('SETTLED');
  const count=Number((getDb().prepare('SELECT count(*) n FROM audit_entries').get() as {n:number}).n);await reconcileChain();expect(Number((getDb().prepare('SELECT count(*) n FROM audit_entries').get() as {n:number}).n)).toBe(count);
 });
 it('keeps an outer successful receipt INCLUDED until finalized, then requires the exact executor event',async()=>{
  seed();final=1n;const e=settled();logs.push(e);operation('settle','SUBMITTED',e.transactionHash);receipt(e.transactionHash,2n,[e]);
  expect((await reconcileOperation('op')).status).toBe('INCLUDED');expect(row('plans','plan_hash',ph).status).toBe('READY');final=3n;
  const op=await reconcileOperation('op');expect(op.status).toBe('CONFIRMED');expect(op.detail.blockHash).toBe(e.blockHash);expect(op.detail.amountOut).toBe('1100000');
 });
 it('rejects an outer successful receipt without the required inner event',async()=>{seed();const hash=labelHash('outer-only');operation('settle','SUBMITTED',hash);receipt(hash,2n,[]);expect((await reconcileOperation('op')).status).toBe('FAILED');});
 it('does not accept the event from another executor or another plan',async()=>{seed();const e=settled(),hash=e.transactionHash;operation('settle','SUBMITTED',hash);receipt(hash,2n,[{...e,address:addr(999)}]);expect((await reconcileOperation('op')).status).toBe('FAILED');});
 it('surfaces RPC failures instead of treating them as an unmined transaction',async()=>{seed();operation('settle','SUBMITTED',labelHash('x'));pc.getTransactionReceipt.mockRejectedValueOnce(new Error('provider offline'));await expect(reconcileOperation('op')).rejects.toMatchObject({code:'RPC_UNAVAILABLE'});expect(row('operations','operation_id','op').status).toBe('SUBMITTED');});
 it('leaves a genuinely unmined submission locked',async()=>{seed();operation('settle','SUBMITTED',labelHash('not-mined'));expect((await reconcileOperation('op')).status).toBe('SUBMITTED');await expect(prepareSettle(ph,crypto.randomUUID())).rejects.toMatchObject({code:'ALREADY_SETTLED'});});
 it('invalidates a previously confirmed receipt and event on reorg, including an empty replacement branch',async()=>{
  seed();const e=settled();logs.push(e);operation('settle','SUBMITTED',e.transactionHash);receipt(e.transactionHash,2n,[e]);await reconcileOperation('op');
  reorg(2n);receipts.delete(e.transactionHash);const s=await reconcileChain();expect(s.reorg).toBe(true);expect(row('operations','operation_id','op').status).toBe('ORPHANED');expect(row('plans','plan_hash',ph).status).toBe('ORPHANED');expect(row('intents','intent_id',id).status).toBe('ACTIVE');
  expect(getDb().prepare("SELECT canonical FROM chain_events WHERE event_name='IntentSettled'").get()).toMatchObject({canonical:0});await expect(preflight(ph)).rejects.toMatchObject({code:'PLAN_MISMATCH'});await expect(prepareSettle(ph,crypto.randomUUID())).rejects.toMatchObject({code:'ALREADY_SETTLED'});
 });
 it('rolls back a reorged registration, retaining linked artifacts as orphaned',async()=>{seed();logs.push(settled());operation();await reconcileChain();reorg(1n);await reconcileChain();expect(row('intents','intent_id',id)).toMatchObject({status:'DRAFT',registration_tx:null});expect(row('plans','plan_hash',ph).status).toBe('ORPHANED');await expect(getIntent(id)).rejects.toMatchObject({code:'NOT_FOUND'});});
 it('recovers nonce burns by policy, authority and nonce and never revives them automatically after reorg',async()=>{
  seed();operation('burn');logs.push(log('NonceBurned',{policyId:pid,authority,nonce:7n},2n));await reconcileChain();expect(row('consents','delta_digest',digest).status).toBe('BURNED');expect(row('operations','operation_id','op').status).toBe('CONFIRMED');
  reorg(2n);await reconcileChain();expect(row('consents','delta_digest',digest).status).toBe('STALE');expect(row('operations','operation_id','op').status).toBe('ORPHANED');
 });
 it('recovers cancellation without a plan link and stales competing plans and stored consents',async()=>{seed();operation('cancel');logs.push(log('IntentCancelled',{intentId:id},2n));await reconcileChain();expect(row('operations','operation_id','op').status).toBe('CONFIRMED');expect(row('intents','intent_id',id).status).toBe('CANCELLED');expect(row('plans','plan_hash',ph).status).toBe('STALE');expect(row('consents','delta_digest',digest).status).toBe('STALE');});
 it('replays a re-included transaction under its new canonical block hash',async()=>{seed();logs.push(settled());operation();await reconcileChain();reorg(2n);logs.push(settled(3n));await reconcileChain();expect(row('operations','operation_id','op').status).toBe('CONFIRMED');expect(getDb().prepare("SELECT block_hash,canonical FROM chain_events WHERE event_name='IntentSettled'").get()).toMatchObject({block_hash:blocks.get(3n)!.hash,canonical:1});});
 it('stores progress for empty ranges, bounds catch-up work and resumes from the checkpoint',async()=>{head=final=800n;logs=[];const first=await reconcileChain(1);expect(first.ready).toBe(false);expect(first.indexedThrough).toBe(256n);const second=await reconcileChain(1);expect(second.indexedThrough).toBe(512n);await expect(requireReconciled()).resolves.toMatchObject({ready:true,indexedThrough:800n});});
 it('does not advance the checkpoint or partially project on an inconsistent RPC log',async()=>{seed();const e=settled();logs.push({...e,blockHash:labelHash('wrong')});await expect(reconcileChain()).rejects.toMatchObject({code:'RPC_UNAVAILABLE'});expect(row('chain_sync','executor',ex).indexed_through).toBe('0');expect(row('plans','plan_hash',ph).status).toBe('READY');expect(getDb().prepare('SELECT count(*) n FROM chain_events').get()).toMatchObject({n:0});});
 it('refuses a finalized tag whose hash disagrees with its canonical height',async()=>{pc.getBlock.mockImplementation(async(o={})=>{const b=blocks.get(o.blockNumber??(o.blockTag==='finalized'?final:head))!;return o.blockTag==='finalized'?{...b,hash:labelHash('inconsistent-finalized')}:b;});await expect(reconcileChain()).rejects.toMatchObject({code:'RPC_UNAVAILABLE'});expect(row('chain_sync','executor',ex).indexed_through).toBe('0');});
 it('reports inconsistent RPC data when a canonical finalized event exists but its receipt is missing',async()=>{seed();const e=settled();logs.push(e);operation('settle','SUBMITTED',e.transactionHash);await expect(reconcileOperation('op')).rejects.toMatchObject({code:'RPC_UNAVAILABLE'});expect(row('operations','operation_id','op').status).toBe('CONFIRMED');});
 it('shares concurrent passes without double-applying events',async()=>{await Promise.all([reconcileChain(),reconcileChain(),reconcileChain()]);expect(getDb().prepare('SELECT count(*) n FROM chain_events').get()).toMatchObject({n:1});});
 it('atomically rejects concurrent preparations with different keys and returns the same result for the original key',async()=>{seed();const keys=[crypto.randomUUID(),crypto.randomUUID()];const results=await Promise.allSettled(keys.map(k=>prepareSettle(ph,k)));expect(results.filter(r=>r.status==='fulfilled'),results.map(r=>r.status==='rejected'?String(r.reason):'ok').join('; ')).toHaveLength(1);const index=results.findIndex(r=>r.status==='fulfilled');const original=(results[index] as PromiseFulfilledResult<{operationId:string}>).value;expect(await prepareSettle(ph,keys[index])).toMatchObject({operationId:original.operationId});expect(getDb().prepare("SELECT count(*) n FROM operations WHERE route='settle'").get()).toMatchObject({n:1});const op=row('operations','operation_id',original.operationId);expect(op.request_digest).toBe(keccak256(JSON.parse(op.response_json).calldata));});
 it('returns one operation for concurrent retries with the same idempotency key',async()=>{seed();const key=crypto.randomUUID();const ops=await Promise.all([prepareSettle(ph,key),prepareSettle(ph,key)]);expect(ops[0].operationId).toBe(ops[1].operationId);});
 it('releases an unacknowledged preparation only after the plan deadline is confirmed without settlement',async()=>{seed();operation();blocks.set(3n,{...blocks.get(3n)!,timestamp:plan.deadline+1n});await reconcileChain();expect(row('operations','operation_id','op').status).toBe('FAILED');});
 it('persists event cursor, operation and receipt details across a real database close and restore',async()=>{
  closeDb();mkdirSync('.tooling',{recursive:true});temp=mkdtempSync('.tooling/f5-test-');process.env.CAELIVREN_DB=temp+'/restart.sqlite';seed();const e=settled();logs.push(e);operation('settle','SUBMITTED',e.transactionHash);receipt(e.transactionHash,2n,[e]);await reconcileOperation('op');
  getDb().exec("VACUUM INTO '"+temp+"/backup.sqlite'");closeDb();process.env.CAELIVREN_DB=temp+'/backup.sqlite';await reconcileChain();const op=await reconcileOperation('op');expect(op.status).toBe('CONFIRMED');expect(op.detail.blockHash).toBe(e.blockHash);expect(row('chain_sync','executor',ex).indexed_through).toBe('3');
 });
 it('backs up the prior schema before an additive migration and refuses unknown versions',()=>{
  closeDb();mkdirSync('.tooling',{recursive:true});temp=mkdtempSync('.tooling/f5-migrate-');const file=temp+'/old.sqlite';let d=new DatabaseSync(file);d.exec("CREATE TABLE meta(key TEXT PRIMARY KEY,value TEXT NOT NULL);INSERT INTO meta VALUES('schema_version','CF-1-db-1');CREATE TABLE retained(value TEXT);INSERT INTO retained VALUES('kept');");d.close();process.env.CAELIVREN_DB=file;
  expect(getDb().prepare('SELECT value FROM retained').get()).toMatchObject({value:'kept'});expect(existsSync(file+'.before-'+SCHEMA_VERSION+'.sqlite')).toBe(true);closeDb();d=new DatabaseSync(file);d.exec("UPDATE meta SET value='CF-1-db-999'");d.close();expect(()=>getDb()).toThrow('Unsupported database');
 });
 it('prepares a hash-checked registration draft without changing on-chain status',async()=>{pc.readContract.mockResolvedValueOnce(0 as never);const r=await prepareIntent({account:f.hard.account,hardConstraints:JSON.parse(stringify(f.hard))});expect(r.status).toBe('DRAFT');expect(r.hardHash).toBe(hashHard(f.hard));expect(row('intents','intent_id',r.intentId)).toMatchObject({status:'DRAFT',registration_tx:null});});
 it('refuses replacing different immutable draft bounds under the same account nonce',async()=>{pc.readContract.mockResolvedValueOnce(0 as never).mockResolvedValueOnce(0 as never);const r=await prepareIntent({account:f.hard.account,hardConstraints:JSON.parse(stringify(f.hard))});await expect(prepareIntent({account:f.hard.account,hardConstraints:JSON.parse(stringify({...f.hard,absoluteMaxInput:f.hard.absoluteMaxInput+1n}))})).rejects.toMatchObject({code:'PLAN_MISMATCH'});expect(row('intents','intent_id',r.intentId).hard_constraints_hash).toBe(hashHard(f.hard));});
 it('rejects numeric wire amounts before registration simulation',async()=>{await expect(prepareIntent({account:f.hard.account,hardConstraints:{...JSON.parse(stringify(f.hard)),absoluteMaxInput:100}})).rejects.toMatchObject({code:'INVALID_SCHEMA'});});
 it('exports candidate diagnostics, frozen manifest evidence and bounded ranking without consent signatures',async()=>{seed();const manifest=await exportCandidates(id);expect(manifest.scope).toMatchObject({bounded:true,globalOptimality:false,signatures:'redacted'});expect(manifest.candidates).toHaveLength(1);expect(manifest.candidates[0].planHash).toBe(ph);expect(JSON.stringify(manifest.candidates)).not.toContain('signature');});
 it('rejects oversized candidate pages and malformed cursors',async()=>{await expect(exportCandidates(id,101)).rejects.toMatchObject({code:'OUT_OF_BOUNDS'});await expect(exportCandidates(id,25,'not-a-cursor')).rejects.toMatchObject({code:'INVALID_SCHEMA'});});
 it('refuses cached bounds that differ from their canonical registration event',async()=>{seed();await reconcileChain();getDb().prepare('UPDATE intents SET hard_constraints_json=? WHERE intent_id=?').run(stringify({...f.hard,recipient:addr(999)}),id);await expect(getIntent(id)).rejects.toMatchObject({code:'PLAN_MISMATCH'});});
 it('pins preflight to its reported block and refuses a changed block identity',async()=>{seed();await preflight(ph);expect(pc.simulateContract).toHaveBeenLastCalledWith(expect.objectContaining({blockNumber:3n}));pc.simulateContract.mockImplementationOnce(async()=>{blocks.set(3n,header(3n,'b','a'));return {result:undefined};});await expect(preflight(ph)).rejects.toMatchObject({code:'RPC_UNAVAILABLE'});});
 it('refuses a provider receipt for another transaction hash',async()=>{seed();const hash=labelHash('requested');operation('settle','SUBMITTED',hash);receipts.set(hash,{...receipt(hash,2n,[]),transactionHash:labelHash('wrong')});await expect(reconcileOperation('op')).rejects.toMatchObject({code:'RPC_UNAVAILABLE'});expect(row('operations','operation_id','op').status).toBe('SUBMITTED');});
 it('rejects a stale unfinalized registration log before using its cached bounds',async()=>{seed();final=0n;logs[0]={...logs[0],blockHash:labelHash('stale-registration')};await expect(getIntent(id)).rejects.toMatchObject({code:'RPC_UNAVAILABLE'});});
 it('defaults to finalized, labels the explicit local depth, and rejects invalid confirmation policy',async()=>{expect(confirmationDepth()).toBe(null);process.env.CAELIVREN_CONFIRMATIONS='2';expect(await reconcileChain()).toMatchObject({target:2n,finality:'confirmations',confirmations:2});process.env.CAELIVREN_CONFIRMATIONS='0';expect(()=>confirmationDepth()).toThrow();});
 it('fails closed on the wrong chain',async()=>{pc.getChainId.mockResolvedValueOnce(1);await expect(reconcileChain()).rejects.toMatchObject({code:'RPC_UNAVAILABLE'});expect(getDb().prepare('SELECT count(*) n FROM chain_events').get()).toMatchObject({n:0});});
});
