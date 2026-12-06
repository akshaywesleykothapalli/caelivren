import {foundryBinary} from './foundry-bin.mjs';
/** LOCAL FORK ONLY. End-to-end rehearsal of the /api/v1 services (src/server/*) against a disposable fork of
 *  current Sepolia with an in-memory database. The governed account is impersonated (anvil) instead of
 *  meta-transactions, and the Treasury signer is rotated on the fork to a throwaway key so a real EIP-712
 *  consent can be signed. Sends nothing to a public network. Output: argv[2] or evidence/F2-api-rehearsal.json (F1 run kept in evidence/F1-api-rehearsal.json). */
// Local-fork evidence uses one block, not Ethereum consensus finality.
process.env.CAELIVREN_CONFIRMATIONS='1';
process.env.CAELIVREN_EVIDENCE_MODE='fork';
import {spawn} from 'node:child_process';
import nodeHttp from 'node:http';
import type {AddressInfo} from 'node:net';
import {writeFile,unlink} from 'node:fs/promises';
import assert from 'node:assert/strict';
import {createPublicClient,createTestClient,createWalletClient,http,parseAbi,parseEther,type Abi,type Address,type Hex,type PublicClient} from 'viem';
import {sepolia} from 'viem/chains';
import {privateKeyToAccount,generatePrivateKey} from 'viem/accounts';
import {sepoliaClient} from '../src/adapters/bloxchain';
const recovery=process.argv.includes('--recovery');
const port=8555,rpc=`http://127.0.0.1:${port}`;
const sourceBlock=((await sepoliaClient().getBlockNumber())-3n).toString();
process.env.SEPOLIA_RPC_URL=rpc;process.env.CAELIVREN_DB=recovery?'data/f5-recovery-rehearsal.sqlite':':memory:';
if(recovery)for(const suffix of ['', '-wal','-shm'])await unlink(process.env.CAELIVREN_DB+suffix).catch(()=>{});process.env.CAELIVREN_LOCAL_ENDPOINTS='1';
const node=spawn(foundryBinary('anvil'),['--port',String(port),'--silent','--fork-url','https://ethereum-sepolia-rpc.publicnode.com','--fork-block-number',sourceBlock,'--no-storage-caching','--gas-limit','200000000','--hardfork','osaka','--timeout','20000','--retries','2'],{stdio:['ignore','ignore','pipe']});let err='';node.stderr?.on('data',d=>{err+=String(d);});
const chain={...sepolia,rpcUrls:{default:{http:[rpc]}}};
const pc=createPublicClient({chain,transport:http(rpc,{timeout:120000})}) as PublicClient;const tc=createTestClient({chain,mode:'anvil',transport:http(rpc)});
const report:{mode:string;sourceBlock:string;checkedAt:string;steps:Record<string,unknown>[];status:string;error?:string}={mode:'local-sepolia-fork API rehearsal (impersonated account, rotated Treasury key on fork; not public evidence)',sourceBlock,checkedAt:new Date().toISOString(),steps:[],status:'RUNNING'};
const step=(name:string,data:Record<string,unknown>={})=>{report.steps.push({name,...JSON.parse(JSON.stringify(data,(_k,v)=>typeof v==='bigint'?v.toString():v))});console.log('✓',name);};
let mfServerRef:nodeHttp.Server|null=null;
const code=async(p:Promise<unknown>)=>{try{await p;return 'OK';}catch(e){return (e as {code?:string}).code??String(e).slice(0,120);}};
try{
 for(let i=0;;i++){try{await pc.getChainId();break;}catch{if(i>480||node.exitCode!==null)throw new Error('fork did not start: '+err.slice(0,300));await new Promise(r=>setTimeout(r,250));}}
 const {ctx}=await import('../src/server/context');const S=(await import('../src/server/plans'));const {getIntent}=await import('../src/server/intents');
 const {buildHard,pools,intentIdFor,SWAP}=await import('../src/swap/live');const {ENS_NAMES}=await import('../src/ens/config');
 const c=ctx();const acct=c.account;
 const send=async(from:Address,address:Address,abi:Abi,functionName:string,args:unknown[]=[],value?:bigint)=>{await tc.impersonateAccount({address:from});await tc.setBalance({address:from,value:parseEther('1')});const w=createWalletClient({chain,account:from,transport:http(rpc)});const h=await w.writeContract({chain,account:from,address,abi,functionName,args,value} as never);const r=await pc.waitForTransactionReceipt({hash:h});assert.equal(r.status,'success',functionName);return h;};
 const erc=parseAbi(['function deposit() payable','function approve(address,uint256) returns(bool)']);
 // Fork-only setup: rotate Treasury signer to a throwaway key so the rehearsal can sign real EIP-712 consent.
 const tKey=generatePrivateKey(),treasury=privateKeyToAccount(tKey);const tId=(await import('../src/protocol/hashes')).policyId(acct,1);
 const pol=await pc.readContract({address:c.registry,abi:c.registryAbi,functionName:'getPolicy',args:[tId]}) as {version:bigint};
 await send(c.signers[0],c.registry,c.registryAbi,'rotateSigner',[acct,1,pol.version,treasury.address]);step('Fork-only: Treasury signer rotated to a throwaway key',{newSigner:treasury.address});
 await send(acct,c.tokenIn,erc as Abi,'deposit',[],SWAP.amountIn);
 const b=await pc.getBlock();const poolByFee=await pools(pc,c.uniswap.factory,c.tokenIn,c.tokenOut,b.number!);
 const hard=buildHard(acct,ENS_NAMES[1].addr,c.tokenIn,c.tokenOut,poolByFee,b.timestamp);
 const nonce=await pc.readContract({address:c.executor,abi:c.executorAbi,functionName:'accountIntentNonce',args:[acct]}) as bigint;const intentId=intentIdFor(11155111,c.executor,acct,nonce);
 await send(acct,c.executor,c.executorAbi,'registerIntent',[hard]);await send(acct,c.tokenIn,erc as Abi,'approve',[c.executor,SWAP.amountIn]);
 const iv=await getIntent(intentId);assert.equal(iv.status,'ACTIVE');step('Intent projected from chain (bounds hash-checked)',{intentId,status:iv.status,hardHash:iv.hardHash});
 // FR-01: the supplier's ENS endpoint record drives discovery. Fork-only: the name owner repoints the record at
 // local manifests; discovery must follow it without code edits, and refuse a bad manifest or a missing record.
 const {ENDPOINT_KEY}=await import('../src/ens/config');
 const base={schema:'caelivren.supplier-manifest.v1',name:'caelivren-supplier.eth',supplier:ENS_NAMES[1].addr,chainId:11155111,acceptedOutputTokens:[c.tokenOut]};
 const mfRoutes:Record<string,unknown>={'/a':{...base,acceptedFeeTiers:[3000]},'/b':{...base,acceptedFeeTiers:[500,3000]},'/evil':{...base,supplier:'0x0000000000000000000000000000000000000001'}};
 const mfServer=nodeHttp.createServer((q,r)=>{const b=mfRoutes[q.url??''];if(!b){r.writeHead(404);r.end();return;}r.writeHead(200,{'content-type':'application/json'});r.end(JSON.stringify(b));});
 await new Promise<void>(ok=>mfServer.listen(0,'127.0.0.1',ok));const mfOrigin=`http://127.0.0.1:${(mfServer.address() as AddressInfo).port}`;
 const resolverAbi=parseAbi(['function setText(bytes name,string key,string value)']);const RESOLVER='0x8163665CF1226F43846001b3a7C35988750901Ce' as Address;
 const dnsName=('0x'+['caelivren-supplier','eth'].map(l=>l.length.toString(16).padStart(2,'0')+Buffer.from(l).toString('hex')).join('')+'00') as Hex;
 const OWNER='0x6A1eF9a9BEd3416FcECB75e0F7E6C210B2Ab493f' as Address;
 const setEndpoint=async(v:string)=>{await send(OWNER,RESOLVER,resolverAbi as Abi,'setText',[dnsName,ENDPOINT_KEY,v]);};
 await setEndpoint(`${mfOrigin}/a`);
 const dA=await S.discover(intentId,{supplierName:'caelivren-supplier.eth'});
 assert.deepEqual([...new Set(dA.plans.map(p=>p.fee))],[3000]);
 step('Discover follows ENS endpoint A (manifest accepts fee 3000 only)',{endpoint:dA.manifest.url,digest:dA.manifest.digest,fees:dA.plans.map(p=>p.fee)});
 await setEndpoint(`${mfOrigin}/evil`);
 assert.equal(await code(S.discover(intentId,{supplierName:'caelivren-supplier.eth'})),'HARD_CONSTRAINT');
 await setEndpoint('');
 assert.equal(await code(S.discover(intentId,{supplierName:'caelivren-supplier.eth'})),'HARD_CONSTRAINT');
 step('Discover refuses a manifest for another supplier and a removed endpoint record',{evil:'HARD_CONSTRAINT (IDENTITY_MISMATCH)',missing:'HARD_CONSTRAINT (ENDPOINT_MISSING)'});
 await setEndpoint(`${mfOrigin}/b`);
 const d=await S.discover(intentId,{supplierName:'caelivren-supplier.eth'});
 assert.deepEqual([...new Set(d.plans.map(p=>p.fee))].sort((x,y)=>x-y),[500,3000]);assert.notEqual(d.manifest.digest,dA.manifest.digest);
 step('Endpoint record changed to B (fees 500+3000): candidate universe changed with no code edit',{endpoint:d.manifest.url,digest:d.manifest.digest,fees:d.plans.map(p=>p.fee)});
 mfServerRef=mfServer;
 const ok=d.plans.filter(p=>p.paretoStatus==='NONDOMINATED').sort((x,y)=>x.required.length-y.required.length);const sel=ok[0];assert(sel&&sel.required.length===1);
 step('Discover: ENS supplier + quotes + solver, persisted snapshot',{snapshotId:d.snapshotId,block:d.sourceBlock,ens:d.ens.status,plans:d.plans.map(p=>({planHash:p.planHash,fee:p.fee,atoms:p.required.length,status:p.paretoStatus})),selected:sel.planHash});
 assert.equal(await code(S.discover(intentId,{supplierName:'caelivren-treasury.eth'})),'HARD_CONSTRAINT');step('Discover refuses a supplier name that does not resolve to the intent recipient',{code:'HARD_CONSTRAINT'});
 const pf0=await S.preflight(sel.planHash);assert.equal(pf0.ready,false);assert.equal(pf0.code,'CONSENT_MISSING');step('Preflight before consent: not ready',{result:pf0.result});
 assert.equal(await code(S.prepareSettle(sel.planHash,crypto.randomUUID())),'CONSENT_MISSING');step('Settle prepare refused without consent',{code:'CONSENT_MISSING'});
 const td=await S.consentRequest(sel.planHash,0);
 const sig=await treasury.signTypedData(td as never);
 const stranger=privateKeyToAccount(generatePrivateKey());const bad=await stranger.signTypedData(td as never);
 assert.equal(await code(S.submitConsent(sel.planHash,{delta:JSON.parse(JSON.stringify(td.message,(_k,v)=>typeof v==='bigint'?v.toString():v)),signature:bad})),'AUTHORITY_MISMATCH');
 const widened={...td.message,newValue:td.message.newValue+1n};
 assert.equal(await code(S.submitConsent(sel.planHash,{delta:JSON.parse(JSON.stringify(widened,(_k,v)=>typeof v==='bigint'?v.toString():v)),signature:sig})),'PLAN_MISMATCH');
 const other=d.plans.find(p=>p.planHash!==sel.planHash)!;
 assert.equal(await code(S.submitConsent(other.planHash,{delta:JSON.parse(JSON.stringify(td.message,(_k,v)=>typeof v==='bigint'?v.toString():v)),signature:sig})),'PLAN_MISMATCH');
 step('Consent refusals: wrong signer, widened value, other plan',{wrongSigner:'AUTHORITY_MISMATCH',widened:'PLAN_MISMATCH',otherPlan:'PLAN_MISMATCH'});
 const wire=JSON.parse(JSON.stringify(td.message,(_k,v)=>typeof v==='bigint'?v.toString():v));
 const r1=await S.submitConsent(sel.planHash,{delta:wire,signature:sig});assert.equal(r1.stored,true);
 const r2=await S.submitConsent(sel.planHash,{delta:wire,signature:sig});assert.equal(r2.duplicate,true);
 step('Treasury consent verified (EIP-712 recompute, enrolled signer, on-chain nonce) and stored; resubmission idempotent',{digest:r1.digest});
 const pf=await S.preflight(sel.planHash);assert.equal(pf.ready,true);step('Preflight with stored consent: ready (eth_call settle as account)',{block:pf.checkedBlock});
 const key=crypto.randomUUID();const prep=await S.prepareSettle(sel.planHash,key) as {operationId:string;calldata:Hex;target:Address};
 const again=await S.prepareSettle(sel.planHash,key) as {operationId:string};assert.equal(again.operationId,prep.operationId);
 assert.equal(await code(S.prepareSettle(other.planHash,key)),'IDEMPOTENCY_CONFLICT');
 step('Settle prepared; same Idempotency-Key returns the same operation; reuse for another plan refused',{operationId:prep.operationId});
 await tc.impersonateAccount({address:acct});const w=createWalletClient({chain,account:acct,transport:http(rpc)});
 const recoverySnapshot=recovery?await tc.snapshot():null;
 const h=await w.sendTransaction({chain,account:acct,to:prep.target,data:prep.calldata});await pc.waitForTransactionReceipt({hash:h});
 if(!recovery)S.markSubmitted(prep.operationId,h);const op=await S.getOperation(prep.operationId);assert.equal(op.status,'CONFIRMED');
 step('Prepared calldata settled on fork; operation CONFIRMED only after IntentSettled for this plan',{txHash:h,detail:op.detail});
 assert.equal(await code(S.prepareSettle(sel.planHash,crypto.randomUUID())),'ALREADY_SETTLED');
 assert.equal(await code(S.discover(intentId,{supplierName:'caelivren-supplier.eth'})),'ALREADY_SETTLED');
 step('After settlement: new settle prepare and rediscovery refused',{code:'ALREADY_SETTLED'});
 const trail=S.auditTrail({intentId});assert(trail.length>=3);step('Audit trail recorded',{categories:trail.map(t=>t.category)});
 if(recovery){
  assert.equal(op.txHash,h);step('Recovery found the settlement hash without markSubmitted (simulated browser-close gap)',{operationId:prep.operationId,txHash:op.txHash});
  const {closeDb}=await import('../src/server/db');closeDb();const reopened=await S.getOperation(prep.operationId);assert.equal(reopened.status,'CONFIRMED');assert.equal(String(reopened.detail.blockHash),String(op.detail.blockHash));
  step('Closed and reopened persistent SQLite: operation, receipt details and index cursor recovered',{operationId:prep.operationId,status:reopened.status});
  await tc.revert({id:recoverySnapshot!});await tc.mine({blocks:1});
  const {reconcileChain}=await import('../src/server/reconcile');const sync=await reconcileChain();assert(sync.reorg);
  const orphan=await S.getOperation(prep.operationId);assert.equal(orphan.status,'ORPHANED');assert.equal((await getIntent(intentId)).status,'ACTIVE');
  assert.equal(await code(S.prepareSettle(sel.planHash,crypto.randomUUID())),'ALREADY_SETTLED');assert.equal(await code(S.preflight(sel.planHash)),'PLAN_MISMATCH');
  step('Anvil reorg removed settlement: event noncanonical, operation/plan ORPHANED, intent ACTIVE, duplicate preparation and old-plan preflight blocked',{status:orphan.status,indexedThrough:sync.indexedThrough});closeDb();
 }
 report.status='PASS';
}catch(e){report.status='FAIL';report.error=String((e as Error).stack??e).slice(0,1500);console.error(report.error);}
finally{mfServerRef?.close();node.kill('SIGTERM');await writeFile(process.argv[2]??'evidence/F2-api-rehearsal.json',JSON.stringify(report,null,2)+'\n');console.log(report.status);process.exit(report.status==='PASS'?0:1);}
