/** Discovery, plan storage, consent verification, preflight and settlement preparation (docs/08, FR-01…FR-11, FR-15).
 *  Every decision is recomputed from chain state; the database only caches and audits. Nothing here signs. */
import {randomUUID,randomBytes} from 'node:crypto';
import {encodeFunctionData,getAddress,parseAbi,keccak256,recoverTypedDataAddress,zeroAddress,type Address,type Hex} from 'viem';
import {domain,hashDelta,hashPlan,policyId} from '../protocol/hashes';
import {signingTypes} from '../protocol/signing-types';
import {solve} from '../protocol/solver';
import type {ConsentDelta,EvaluatedCandidate,PolicySnapshot,QuoteEvidence,RequiredAtom,SettlementPlan} from '../protocol/types';
import {resolveProvider,type Resolution} from '../ens/resolve';
import {fetchManifest,localEndpointsAllowed,universeFor} from '../ens/manifest';
import {candidates as quoteCandidates,readPolicies,select,simulateSettle,SWAP} from '../swap/live';
import {ctx,rpc,CHAIN_ID} from './context';
import {getDb,now,tx} from './db';
import {ApiError,type Code} from './errors';
import {fromWire,stringify,toWire} from './codec';
import {getIntent} from './intents';
import {requestSessionId} from './request-context';
import {evidenceMode} from './mode';
import {requireReconciled,reconcileOperation} from './reconcile';

export const LIMITS={maxCandidates:12,maxAtoms:8,deltaWindow:840n,maxWindow:900n} as const;
const factoryAbi=parseAbi(['function getPool(address,address,uint24) view returns(address)']);
type Envelope={plan:SettlementPlan;quote:QuoteEvidence;refs:{policyId:Hex;version:bigint}[];title:string;candidateId:string;required:RequiredAtom[];inclusionMinimalSets:RequiredAtom[][];hardRejections:string[];paretoStatus:EvaluatedCandidate['paretoStatus'];policySnapshotId:string;discoverySnapshotId:string;sourceBlock:bigint;sourceBlockHash:Hex};
const audit=(category:string,data:unknown,ids:{intentId?:string;planHash?:string;requestId?:string}={})=>getDb().prepare('INSERT INTO audit_entries(entry_id,request_id,intent_id,plan_hash,category,sanitized_json,created_at) VALUES(?,?,?,?,?,?,?)').run(randomUUID(),ids.requestId??null,ids.intentId??null,ids.planHash??null,category,stringify(data),now());
const lc=(a:string)=>a.toLowerCase();
const intentOf=(planHash:string)=>(getDb().prepare('SELECT intent_id FROM plans WHERE plan_hash=?').get(planHash) as {intent_id:string}|undefined)?.intent_id;

/** Maps a decoded executor custom error to the API code (docs/08). */
export function codeFor(err:string):Code{
 const m:Record<string,Code>={MissingDelta:'CONSENT_MISSING',ExtraDelta:'CONSENT_MISSING',InvalidDelta:'PLAN_MISMATCH',InvalidSignature:'AUTHORITY_MISMATCH',PolicyStale:'POLICY_STALE',PolicyPaused:'POLICY_STALE',Expired:'EXPIRED',NonceUsed:'NONCE_CONFLICT',IntentInactive:'ALREADY_SETTLED',UnknownIntent:'NOT_FOUND',HardConstraint:'HARD_CONSTRAINT',InvalidPlan:'PLAN_MISMATCH',PoolMismatch:'PLAN_MISMATCH',OutputTooLow:'QUOTE_UNAVAILABLE',InputMismatch:'PLAN_MISMATCH',WrongAccount:'AUTHORITY_MISMATCH'};
 return m[err]??'INTERNAL';
}

// ---------- discovery ----------
export async function discover(intentId:Hex,o:{supplierName:string;amountIn?:bigint;maxCandidates?:number},requestId?:string){
 const c=ctx();const intent=await getIntent(intentId);
 if(intent.status==='SETTLED')throw new ApiError('ALREADY_SETTLED','This intent is already settled.');
 if(intent.status==='CANCELLED')throw new ApiError('ALREADY_SETTLED','This intent was cancelled.');
 if(intent.status==='EXPIRED')throw new ApiError('EXPIRED','This intent has expired.');
 const hard=intent.hard;const amountIn=o.amountIn??SWAP.amountIn;
 if(amountIn<=0n||amountIn>hard.absoluteMaxInput)throw new ApiError('OUT_OF_BOUNDS','amountIn must be positive and within the intent cap.');
 const max=Math.min(o.maxCandidates??LIMITS.maxCandidates,LIMITS.maxCandidates);
 const b=await rpc(()=>c.pc.getBlock());const block={number:b.number!,hash:b.hash!,timestamp:b.timestamp};
 if(block.timestamp+SWAP.planTtl>hard.deadline)throw new ApiError('EXPIRED','Intent deadline is too close for a new plan.');
 // ENS: the named supplier must resolve, at this block, to the intent's immutable recipient.
 const ens:Resolution=await rpc(()=>resolveProvider(c.pc as never,o.supplierName,{addr:hard.recipient,endpointRequired:true},block.number));
 if(ens.status!=='OK')throw new ApiError('HARD_CONSTRAINT',`ENS supplier check failed: ${ens.status}.`,false,{ens:toWire(ens)});
 // The ENS endpoint record names the supplier manifest; it narrows the universe inside the hard bounds (FR-01).
 const mf=await fetchManifest(ens.endpoint!,{local:localEndpointsAllowed(),expect:{name:o.supplierName,supplier:hard.recipient,chainId:CHAIN_ID}});
 if(mf.status!=='OK')throw new ApiError('HARD_CONSTRAINT',`Supplier manifest refused: ${mf.status}.`,mf.status==='TIMEOUT'||mf.status==='FETCH_FAILED'||mf.status==='DNS_FAILED',{manifest:{status:mf.status,url:mf.url,detail:mf.detail}});
 const uni=universeFor(hard,mf.manifest!);
 if(!uni.outputs.length||!uni.fees.length)throw new ApiError('HARD_CONSTRAINT','The supplier manifest accepts nothing inside the intent bounds.',false,{excluded:uni.excluded});
 const manifestEvidence={url:mf.url,digest:mf.digest,bytes:mf.bytes,fetchedAt:mf.fetchedAt,ensBlock:ens.block,manifest:mf.manifest,universe:{outputs:uni.outputs.map(x=>x.token),fees:uni.fees,excluded:uni.excluded}};
 const {policies,root}=await rpc(()=>readPolicies(c.pc,c.registry,c.registryAbi,hard.account,block.number));
 const failures:{route:string;reason:string}[]=[];const evaluatedAll:EvaluatedCandidate[]=[];
 for(const out of uni.outputs){
  const poolByFee:Record<number,Address>={};
  for(const fee of uni.fees){
   const p=await rpc(()=>c.pc.readContract({address:c.uniswap.factory,abi:factoryAbi,functionName:'getPool',args:[hard.tokenIn,out.token,fee],blockNumber:block.number}));
   if(p===zeroAddress){failures.push({route:`${out.token}/${fee}`,reason:'no pool'});continue;}
   if(!hard.pools.some(x=>lc(x)===lc(p))){failures.push({route:`${out.token}/${fee}`,reason:'pool not in intent bounds'});continue;}
   poolByFee[fee]=p;
  }
  if(!Object.keys(poolByFee).length)continue;
  try{const r=await quoteCandidates(c.pc,{chainId:CHAIN_ID,executor:c.executor,router:c.uniswap.router,quoter:c.uniswap.quoter,intentId:intent.intentId,hard,policies,root,poolByFee,tokenOut:out.token,amountIn,fees:uni.fees,block});evaluatedAll.push(...r.evaluated);}
  catch{failures.push({route:`${out.token}`,reason:'quote failed'});}
 }
 const universe=evaluatedAll.slice(0,max);
 if(!universe.length)throw new ApiError('QUOTE_UNAVAILABLE','No quote-backed candidate within the intent bounds.',true,{failures});
 const evaluated=solve(universe,hard,policies); // Pareto across every asset and fee in the bounded universe
 if(evaluated.some(e=>e.required.length>LIMITS.maxAtoms))throw new ApiError('OUT_OF_BOUNDS','Candidate needs more consent atoms than allowed.');
 const refs=[policies.treasury,policies.supplier,policies.security].map((p,i)=>({policyId:policyId(hard.account,i+1),version:p.version}));
 const psId=randomUUID(),dsId=randomUUID();
 const plans=evaluated.map(e=>({hash:hashPlan(e.plan,CHAIN_ID,c.executor),e}));
 tx(()=>{const d=getDb();
  d.prepare('INSERT INTO policy_snapshots(snapshot_id,chain_id,registry,policy_root,source_block,source_block_hash,policies_json,created_at) VALUES(?,?,?,?,?,?,?,?)').run(psId,String(CHAIN_ID),lc(c.registry),root,block.number.toString(),block.hash,stringify(policies),now());
  d.prepare('INSERT INTO discovery_snapshots(snapshot_id,mode,chain_id,source_block,source_block_hash,manifest_json,ens_evidence_json,failures_json,complete,solver_version,created_at) VALUES(?,?,?,?,?,?,?,?,?,?,?)').run(dsId,evidenceMode(),String(CHAIN_ID),block.number.toString(),block.hash,stringify(manifestEvidence),stringify(ens),stringify(failures),failures.length?0:1,'solver-2d-v1',now());
  for(const {hash,e} of plans){
   const env:Envelope={plan:e.plan,quote:e.quote,refs,title:e.title,candidateId:e.id,required:e.required,inclusionMinimalSets:e.inclusionMinimalSets,hardRejections:e.hardRejections,paretoStatus:e.paretoStatus,policySnapshotId:psId,discoverySnapshotId:dsId,sourceBlock:block.number,sourceBlockHash:block.hash};
   const status=e.hardRejections.length?'HARD_REJECTED':e.paretoStatus==='DOMINATED'?'DIAGNOSED':e.required.length?'AWAITING_CONSENT':'READY';
   d.prepare('INSERT OR IGNORE INTO plans(plan_hash,chain_id,executor,intent_id,policy_snapshot_id,discovery_snapshot_id,envelope_json,diagnosis_json,status,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?,?,?,?)')
    .run(hash,String(CHAIN_ID),lc(c.executor),intent.intentId,psId,dsId,stringify(env),stringify({hardRejections:e.hardRejections,required:e.required,paretoStatus:e.paretoStatus}),status,now(),now());
  }
  audit('discover',{snapshotId:dsId,block:block.number,manifest:{url:mf.url,digest:mf.digest,fees:uni.fees,outputs:uni.outputs.map(x=>x.token)},candidates:plans.map(p=>({planHash:p.hash,id:p.e.id,status:p.e.paretoStatus,atoms:p.e.required.length})),failures},{intentId:intent.intentId,requestId});
 });
 const sel=select(evaluated);const selectedPlanHash=sel?plans.find(p=>p.e===sel)!.hash:null;
 return {snapshotId:dsId,policySnapshotId:psId,sourceBlock:block.number,sourceBlockHash:block.hash,complete:failures.length===0,failures,ens,manifest:manifestEvidence,selectedPlanHash,plans:plans.map(p=>summary(p.hash,p.e))};
}
const summary=(hash:Hex,e:EvaluatedCandidate)=>({planHash:hash,candidateId:e.id,title:e.title,tokenOut:e.plan.tokenOut,fee:e.plan.fee,amountIn:e.plan.amountIn,quotedAmountOut:e.quote.quotedAmountOut,minAmountOut:e.plan.minAmountOut,paretoStatus:e.paretoStatus,hardRejections:e.hardRejections,required:e.required,deadline:e.plan.deadline});

// ---------- plan read ----------
export function loadPlan(planHash:Hex){
 if(!/^0x[0-9a-f]{64}$/i.test(planHash))throw new ApiError('INVALID_SCHEMA','planHash must be bytes32 hex.');
 const row=getDb().prepare('SELECT * FROM plans WHERE plan_hash=?').get(lc(planHash)) as Record<string,string>|undefined;
 if(!row)throw new ApiError('NOT_FOUND','Unknown plan.');
 const env=fromWire<Envelope>(JSON.parse(row.envelope_json));
 if(hashPlan(env.plan,CHAIN_ID,ctx().executor)!==lc(planHash))throw new ApiError('PLAN_MISMATCH','Stored plan does not hash to its key.');
 return {row,env};
}
export function consentsFor(planHash:Hex){
 return (getDb().prepare("SELECT * FROM consents WHERE plan_hash=? AND status='STORED' ORDER BY created_at").all(lc(planHash)) as Record<string,string>[]).map(r=>({digest:r.delta_digest,delta:fromWire<ConsentDelta>(JSON.parse(r.delta_json)),signature:r.signature as Hex,createdAt:r.created_at}));
}
/** Full typed-data request for one required atom: the authority's wallet signs exactly this. */
export async function consentRequest(planHash:Hex,atomIndex:number){
 const {env}=loadPlan(planHash);const a=env.required[atomIndex];if(!a)throw new ApiError('NOT_FOUND','No such required consent for this plan.');
 const c=ctx();const t=(await rpc(()=>c.pc.getBlock())).timestamp;
 const validUntil=t+LIMITS.deltaWindow<env.plan.deadline?t+LIMITS.deltaWindow:env.plan.deadline;
 if(validUntil<=t)throw new ApiError('EXPIRED','Plan deadline has passed; rediscover.');
 const nonce=BigInt('0x'+randomBytes(8).toString('hex'));
 const message:ConsentDelta={...a,planHash:lc(planHash) as Hex,nonce,validAfter:t-60n,validUntil};
 return {domain:domain(CHAIN_ID,c.executor),types:{ConsentDelta:signingTypes.ConsentDelta},primaryType:'ConsentDelta' as const,message};
}
export async function getPlan(planHash:Hex){
 const {env}=loadPlan(planHash);const intent=await getIntent(env.plan.intentId);const {row}=loadPlan(planHash);
 // Show stored, consumed (used by the confirmed settlement) and burned (revoked on-chain) consents; stale ones are omitted.
 const consents=(getDb().prepare("SELECT delta_digest,delta_json,status FROM consents WHERE plan_hash=? AND status IN ('STORED','CONSUMED','BURNED') ORDER BY created_at DESC").all(lc(planHash)) as Record<string,string>[]).map(r=>({digest:r.delta_digest,status:r.status,delta:fromWire<ConsentDelta>(JSON.parse(r.delta_json))}));
 const atoms=env.required.map((a,i)=>{const x=consents.find(k=>matchesAtom(k.delta,a));return {index:i,atom:a,consent:x?.digest??null,consentStatus:x?.status??null};});
 return {planHash:lc(planHash),status:row.status,intent:{intentId:intent.intentId,status:intent.status,hard:intent.hard,hardHash:intent.hardHash,registrationTx:intent.registrationTx},plan:env.plan,quote:env.quote,policyRefs:env.refs,title:env.title,paretoStatus:env.paretoStatus,hardRejections:env.hardRejections,inclusionMinimalSets:env.inclusionMinimalSets,requirements:atoms,sourceBlock:env.sourceBlock,sourceBlockHash:env.sourceBlockHash,executor:ctx().executor,chainId:CHAIN_ID};
}
const matchesAtom=(d:ConsentDelta,a:RequiredAtom)=>lc(d.policyId)===lc(a.policyId)&&d.policyVersion===a.policyVersion&&lc(d.authority)===lc(a.authority)&&d.kind===a.kind&&lc(d.asset)===lc(a.asset)&&d.oldValue===a.oldValue&&d.newValue===a.newValue;

// ---------- consents ----------
export async function submitConsent(planHash:Hex,input:{delta:unknown;signature:unknown},requestId?:string){
 await requireReconciled();const {row,env}=loadPlan(planHash);const c=ctx();
 if(['ORPHANED','STALE','EXPIRED','CONFIRMED','HARD_REJECTED','SUBMITTED','INCLUDED'].includes(row.status))throw new ApiError('PLAN_MISMATCH',`Plan is ${row.status}; consent not accepted.`);
 if(typeof input.signature!=='string'||!/^0x[0-9a-fA-F]{130}$/.test(input.signature))throw new ApiError('INVALID_SCHEMA','signature must be a 65-byte hex string.');
 let d:ConsentDelta;try{d=fromWire<ConsentDelta>(input.delta);for(const k of ['planHash','policyId','authority','asset'] as const)if(typeof d[k]!=='string')throw 0;d={...d,authority:getAddress(d.authority),asset:getAddress(d.asset),kind:Number(d.kind)};}catch{throw new ApiError('INVALID_SCHEMA','delta does not match the ConsentDelta schema.');}
 if(lc(d.planHash)!==lc(planHash))throw new ApiError('PLAN_MISMATCH','Consent is bound to a different plan.');
 const atom=env.required.find(a=>matchesAtom(d,a));if(!atom)throw new ApiError('PLAN_MISMATCH','Consent does not match any required exception of this plan.');
 const t=(await rpc(()=>c.pc.getBlock())).timestamp;
 if(d.validUntil<d.validAfter||d.validUntil-d.validAfter>LIMITS.maxWindow||d.validUntil>env.plan.deadline)throw new ApiError('OUT_OF_BOUNDS','Consent window is invalid (max 900 s, must end by the plan deadline).');
 if(d.validUntil<=t)throw new ApiError('EXPIRED','Consent has already expired.');
 const signer=await recoverTypedDataAddress({domain:domain(CHAIN_ID,c.executor),types:{ConsentDelta:signingTypes.ConsentDelta},primaryType:'ConsentDelta',message:d,signature:input.signature as Hex});
 if(lc(signer)!==lc(atom.authority))throw new ApiError('AUTHORITY_MISMATCH','Signature does not recover to the enrolled authority for this exception.');
 const p=await rpc(()=>c.pc.readContract({address:c.registry,abi:c.registryAbi,functionName:'getPolicy',args:[d.policyId]})) as {version:bigint;signer:Address;paused:boolean};
 if(p.version!==d.policyVersion||lc(p.signer)!==lc(d.authority)||p.paused)throw new ApiError('POLICY_STALE','The policy changed since discovery. Rediscover and sign again.');
 if(await rpc(()=>c.pc.readContract({address:c.executor,abi:c.executorAbi,functionName:'usedNonce',args:[d.policyId,d.authority,d.nonce]})))throw new ApiError('NONCE_CONFLICT','This consent nonce is already used on-chain.');
 const digest=hashDelta(d,CHAIN_ID,c.executor);
 return tx(()=>{const db=getDb();
  const same=db.prepare('SELECT plan_hash FROM consents WHERE delta_digest=?').get(digest) as {plan_hash:string}|undefined;
  if(same)return {digest,stored:false,duplicate:true};
  const clash=db.prepare('SELECT plan_hash FROM consents WHERE chain_id=? AND executor=? AND policy_id=? AND authority=? AND nonce=?').get(String(CHAIN_ID),lc(c.executor),lc(d.policyId),lc(d.authority),d.nonce.toString());
  if(clash)throw new ApiError('NONCE_CONFLICT','This authority already used that nonce for another consent.');
  db.prepare("UPDATE consents SET status='STALE' WHERE plan_hash=? AND policy_id=? AND authority=? AND status='STORED'").run(lc(planHash),lc(d.policyId),lc(d.authority));
  db.prepare("INSERT INTO consents(delta_digest,chain_id,executor,plan_hash,policy_id,authority,policy_version,nonce,delta_json,signature,status,created_at) VALUES(?,?,?,?,?,?,?,?,?,?,'STORED',?)")
   .run(digest,String(CHAIN_ID),lc(c.executor),lc(planHash),lc(d.policyId),lc(d.authority),d.policyVersion.toString(),d.nonce.toString(),stringify(d),input.signature as string,now());
  audit('consent',{planHash,digest,authority:d.authority,kind:d.kind,oldValue:d.oldValue,newValue:d.newValue,validUntil:d.validUntil},{intentId:env.plan.intentId,planHash,requestId});
  return {digest,stored:true,duplicate:false};});
}

// ---------- preflight / settle ----------
export async function preflight(planHash:Hex){
 await requireReconciled();const {row,env}=loadPlan(planHash);const c=ctx();
 if(row.status==='ORPHANED')throw new ApiError('PLAN_MISMATCH','Plan was affected by a chain reorganization. Rediscover and obtain fresh consent.');
 const consents=consentsFor(planHash);const deltas:{delta:ConsentDelta;signature:Hex}[]=[];const missing:RequiredAtom[]=[];
 for(const a of env.required){const x=[...consents].reverse().find(k=>matchesAtom(k.delta,a));if(x)deltas.push({delta:x.delta,signature:x.signature});else missing.push(a);}
 const b=await rpc(()=>c.pc.getBlock());
 const args=[env.plan,env.refs,env.quote,deltas] as const;
 const result=missing.length?'MissingDelta':await rpc(()=>simulateSettle(c.pc,c.executor,c.executorAbi,env.plan.account,args as unknown as unknown[],b.number!));
 if((await rpc(()=>c.pc.getBlock({blockNumber:b.number!}))).hash!==b.hash)throw new ApiError('RPC_UNAVAILABLE','Chain changed during preflight. Retry.',true);
 const ready=result==='OK';
 return {ready,result,code:ready?null:codeFor(result),missing,checkedBlock:b.number!,checkedBlockHash:b.hash!,args:toWire(args),deltas};
}
export async function prepareSettle(planHash:Hex,idempotencyKey:string,requestId?:string){
 await requireReconciled();const {env}=loadPlan(planHash);const c=ctx();
 const existing=getDb().prepare("SELECT * FROM operations WHERE session_id=? AND route='settle' AND idempotency_key=?").get(requestSessionId(),idempotencyKey) as Record<string,string>|undefined;
 if(existing){if(existing.plan_hash!==lc(planHash))throw new ApiError('IDEMPOTENCY_CONFLICT','Idempotency-Key already used for a different plan.');return JSON.parse(existing.response_json);}
 const intent=await getIntent(env.plan.intentId);
 const concurrent=getDb().prepare("SELECT * FROM operations WHERE session_id=? AND route='settle' AND idempotency_key=?").get(requestSessionId(),idempotencyKey) as Record<string,string>|undefined;
 if(concurrent){if(concurrent.plan_hash!==lc(planHash))throw new ApiError('IDEMPOTENCY_CONFLICT','Idempotency-Key already used for a different plan.');return JSON.parse(concurrent.response_json);}
 if(intent.status!=='ACTIVE')throw new ApiError(intent.status==='EXPIRED'?'EXPIRED':'ALREADY_SETTLED',`Intent is ${intent.status}.`);
 assertNoSettlement(env.plan.intentId);
 const pf=await preflight(planHash);
 if(!pf.ready)throw new ApiError(pf.code??'INTERNAL',`Preflight failed: ${pf.result}.`,false,{missing:toWire(pf.missing)});
 const calldata=encodeFunctionData({abi:c.executorAbi,functionName:'settle',args:[env.plan,env.refs,env.quote,pf.deltas] as never});
 const operationId=randomUUID();
 const response={operationId,status:'PREPARED',account:env.plan.account,target:c.executor,functionName:'settle',args:pf.args,calldata,checkedBlock:pf.checkedBlock.toString(),note:'Owner signs this exact call as a governed meta-transaction; the broadcaster submits it. A prepared operation is not a settlement.'};
 return tx(()=>{
  const sameKey=getDb().prepare("SELECT * FROM operations WHERE session_id=? AND route='settle' AND idempotency_key=?").get(requestSessionId(),idempotencyKey) as Record<string,string>|undefined;
  if(sameKey){if(sameKey.plan_hash!==lc(planHash))throw new ApiError('IDEMPOTENCY_CONFLICT','Idempotency-Key already used for a different plan.');return JSON.parse(sameKey.response_json);}
  assertNoSettlement(env.plan.intentId);
  getDb().prepare("INSERT INTO operations(operation_id,session_id,route,idempotency_key,request_digest,plan_hash,status,response_json,created_at,updated_at,expires_at) VALUES(?,?,?,?,?,?,'PREPARED',?,?,?,?)")
  .run(operationId,requestSessionId(),'settle',idempotencyKey,keccak256(calldata),lc(planHash),stringify(response),now(),now(),new Date(Date.now()+86400000).toISOString());
  audit('settle-prepared',{operationId,planHash},{intentId:env.plan.intentId,planHash,requestId});return response;});
}
/** PREPARED also holds the intent lock: a closed browser may have broadcast without acknowledging it. */
function assertNoSettlement(intentId:string){
 const live=getDb().prepare("SELECT o.operation_id FROM operations o JOIN plans p ON p.plan_hash=o.plan_hash WHERE p.intent_id=? AND p.chain_id=? AND p.executor=? AND o.route='settle' AND o.status IN ('PREPARED','GOVERNANCE_PENDING','SUBMITTED','INCLUDED','ORPHANED','CONFIRMED') LIMIT 1").get(lc(intentId),String(CHAIN_ID),lc(ctx().executor)) as {operation_id:string}|undefined;
 if(live)throw new ApiError('ALREADY_SETTLED','A settlement operation already exists for this intent. Recover or review it before creating another.',false,{operationId:live.operation_id});
}
export function markSubmitted(operationId:string,txHash:string){
 if(!/^0x[0-9a-fA-F]{64}$/.test(txHash))throw new ApiError('INVALID_SCHEMA','txHash must be a 32-byte hex string.');
 return tx(()=>{
  const op=getDb().prepare('SELECT * FROM operations WHERE operation_id=?').get(operationId) as Record<string,string>|undefined;
  if(!op)throw new ApiError('NOT_FOUND','Unknown operation.');
  if(op.tx_hash&&lc(op.tx_hash)!==lc(txHash))throw new ApiError('IDEMPOTENCY_CONFLICT','Operation already has a different transaction.');
  getDb().prepare("UPDATE operations SET tx_hash=?,status=CASE WHEN status='PREPARED' THEN 'SUBMITTED' ELSE status END,updated_at=? WHERE operation_id=?").run(lc(txHash),now(),operationId);
  if(!op.tx_hash)audit('operation-submitted',{operationId,route:op.route,txHash:lc(txHash)},{planHash:op.plan_hash??undefined,intentId:opIntent(op)});
  return getDb().prepare('SELECT * FROM operations WHERE operation_id=?').get(operationId);
 });
}

/** Lifecycle: a receipt alone is not settlement; CONFIRMED needs IntentSettled for this exact plan hash. */
/** Intent an operation belongs to: via its plan, or (cancel) recorded in the prepared response. */
function opIntent(op:Record<string,string>){return (op.plan_hash?intentOf(op.plan_hash):undefined)??(JSON.parse(op.response_json) as {intentId?:string}).intentId;}
/** eth_call a function on the executor as `from`; returns 'OK' or the decoded custom error name. */
async function simExecutor(from:Address,functionName:string,args:unknown[]):Promise<string>{
 const c=ctx();
 try{await c.pc.simulateContract({address:c.executor,abi:c.executorAbi,functionName,args,account:from} as never);return 'OK';}
 catch(e){const {BaseError,ContractFunctionRevertedError}=await import('viem');if(e instanceof BaseError){const r=e.walk(x=>x instanceof ContractFunctionRevertedError) as InstanceType<typeof ContractFunctionRevertedError>|null;if(r?.data?.errorName)return r.data.errorName;}throw new ApiError('RPC_UNAVAILABLE','Simulation failed without a contract error.',true);}
}
function existingOp(route:string,key:string,matches:(r:Record<string,unknown>)=>boolean){
 const ex=getDb().prepare('SELECT response_json FROM operations WHERE session_id=? AND route=? AND idempotency_key=?').get(requestSessionId(),route,key) as {response_json:string}|undefined;
 if(!ex)return null;const r=JSON.parse(ex.response_json) as Record<string,unknown>;
 if(!matches(r))throw new ApiError('IDEMPOTENCY_CONFLICT','Idempotency-Key already used for a different request.');return r;
}
function storeOp(route:string,key:string,planHash:string|null,calldata:Hex,response:Record<string,unknown>,auditData:Record<string,unknown>,ids:{intentId?:string;planHash?:string;requestId?:string}){
 tx(()=>{getDb().prepare("INSERT INTO operations(operation_id,session_id,route,idempotency_key,request_digest,plan_hash,status,response_json,created_at,updated_at,expires_at) VALUES(?,?,?,?,?,?,'PREPARED',?,?,?,?)")
  .run(response.operationId as string,requestSessionId(),route,key,keccak256(calldata),planHash,stringify(response),now(),now(),new Date(Date.now()+86400000).toISOString());
  audit(`${route}-prepared`,auditData,ids);});
}

// ---------- cancel / burn (FR-14) ----------
/** Cancellation calldata for the governed account (owner signs, broadcaster submits). Chain cancellation is required. */
export async function prepareCancel(intentId:Hex,idempotencyKey:string,requestId?:string){
 await requireReconciled();
 const prior=existingOp('cancel',idempotencyKey,r=>r.intentId===lc(intentId));if(prior)return prior;
 const c=ctx();const intent=await getIntent(intentId);
 if(intent.status==='SETTLED'||intent.status==='CANCELLED')throw new ApiError('ALREADY_SETTLED',`Intent is ${intent.status}; nothing to cancel.`);
 const sim=await rpc(()=>simExecutor(intent.account,'cancelIntent',[intent.intentId]));
 if(sim!=='OK')throw new ApiError(codeFor(sim),`Cancellation simulation returned ${sim}.`);
 const inflight=getDb().prepare("SELECT o.operation_id FROM operations o JOIN plans p ON p.plan_hash=o.plan_hash WHERE p.intent_id=? AND o.route='settle' AND o.status IN ('SUBMITTED','INCLUDED')").get(intent.intentId) as {operation_id:string}|undefined;
 const calldata=encodeFunctionData({abi:c.executorAbi,functionName:'cancelIntent',args:[intent.intentId]});
 const response={operationId:randomUUID(),status:'PREPARED',route:'cancel',intentId:intent.intentId,account:intent.account,target:c.executor,functionName:'cancelIntent',args:[intent.intentId],calldata,
  note:'Owner signs this exact call as a governed meta-transaction; the broadcaster submits it. The intent is cancelled only when IntentCancelled is mined.'+(inflight?' A settlement for this intent is already submitted: whichever is mined first wins.':'')};
 storeOp('cancel',idempotencyKey,null,calldata,response,{operationId:response.operationId,intentId:intent.intentId,settleInFlight:!!inflight},{intentId:intent.intentId,requestId});
 return response;
}
/** Nonce burn for one consent. Only the consent's authority, while it is still the policy signer, can send it. */
export async function prepareBurn(planHash:Hex,digest:Hex,idempotencyKey:string,requestId?:string){
 await requireReconciled();
 const prior=existingOp('burn',idempotencyKey,r=>r.digest===lc(digest));if(prior)return prior;
 const {env}=loadPlan(planHash);const c=ctx();
 if(!/^0x[0-9a-fA-F]{64}$/.test(digest))throw new ApiError('INVALID_SCHEMA','digest must be bytes32 hex.');
 const row=getDb().prepare('SELECT * FROM consents WHERE delta_digest=? AND plan_hash=?').get(lc(digest),lc(planHash)) as Record<string,string>|undefined;
 if(!row)throw new ApiError('NOT_FOUND','No such consent for this plan.');
 if(row.status==='CONSUMED')throw new ApiError('ALREADY_SETTLED','This consent was already used in settlement.');
 if(row.status==='BURNED')throw new ApiError('NONCE_CONFLICT','This consent nonce is already burned.');
 const d=fromWire<ConsentDelta>(JSON.parse(row.delta_json));
 if(await rpc(()=>c.pc.readContract({address:c.executor,abi:c.executorAbi,functionName:'usedNonce',args:[d.policyId,d.authority,d.nonce]})))throw new ApiError('NONCE_CONFLICT','This consent nonce is already used on-chain.');
 const p=await rpc(()=>c.pc.readContract({address:c.registry,abi:c.registryAbi,functionName:'getPolicy',args:[d.policyId]})) as {signer:Address;version:bigint};
 if(lc(p.signer)!==lc(d.authority))throw new ApiError('POLICY_STALE','The policy signer has changed; this consent is already unusable and the old signer cannot burn it.');
 const sim=await rpc(()=>simExecutor(d.authority,'burnNonce',[d.policyId,d.nonce]));
 if(sim!=='OK')throw new ApiError(codeFor(sim),`Burn simulation returned ${sim}.`);
 const calldata=encodeFunctionData({abi:c.executorAbi,functionName:'burnNonce',args:[d.policyId,d.nonce]});
 const response={operationId:randomUUID(),status:'PREPARED',route:'burn',digest:lc(digest),planHash:lc(planHash),from:d.authority,target:c.executor,functionName:'burnNonce',args:[d.policyId,d.nonce.toString()],calldata,
  note:'The authority sends this transaction from its own wallet. The consent is revoked only when NonceBurned is mined.'};
 storeOp('burn',idempotencyKey,lc(planHash),calldata,response,{operationId:response.operationId,digest:lc(digest),authority:d.authority,nonce:d.nonce},{intentId:env.plan.intentId,planHash,requestId});
 return response;
}

/** Canonical event + configured finality required; confirmed receipts are rechecked on reads. */
export async function getOperation(operationId:string){return reconcileOperation(operationId);}
export function auditTrail(filter:{intentId?:string;planHash?:string}){
 const d=getDb();const rows=filter.planHash?d.prepare('SELECT * FROM audit_entries WHERE plan_hash=? ORDER BY created_at').all(lc(filter.planHash)):d.prepare('SELECT * FROM audit_entries WHERE intent_id=? ORDER BY created_at').all(lc(filter.intentId??''));
 return (rows as Record<string,string>[]).map(r=>({at:r.created_at,category:r.category,data:JSON.parse(r.sanitized_json)}));
}
export type {PolicySnapshot};
