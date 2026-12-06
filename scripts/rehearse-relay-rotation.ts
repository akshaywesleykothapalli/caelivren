import {foundryBinary} from './foundry-bin.mjs';
/** LOCAL FORK ONLY. Rehearses src/setup/governed.ts against a disposable fork of current Ethereum Sepolia with
 *  random throwaway Anvil accounts. Sends nothing to a public network. Fork gas is NOT predictive of Sepolia gas
 *  (anvil 1.7.1 cannot run the Amsterdam fork; osaka is used). */
import {spawn} from 'node:child_process';
import {readFile,writeFile} from 'node:fs/promises';
import assert from 'node:assert/strict';
import {createPublicClient,createWalletClient,createTestClient,http,parseAbi,type Abi,type Address,type Hex,type PublicClient} from 'viem';
import {sepolia} from 'viem/chains';
import {generatePrivateKey,privateKeyToAccount} from 'viem/accounts';
import {BasicFactory,getOfficialAddress} from '@bloxchain/sdk';
import {officialNetwork,sepoliaClient,uniswap} from '../src/adapters/bloxchain';
import {buildHard,pools,readPolicies,candidates,select,intentIdFor,deltaFor,SWAP} from '../src/swap/live';
import {domain,policyId} from '../src/protocol/hashes';
import {signingTypes} from '../src/protocol/signing-types';
import {checkRelayRotation,prepareRelayRotationRequest,signRelayRotation,prepareRelayRotationApproval} from '../src/setup/relay-rotation';
import {auditGovernance} from '../src/public-demo/governance';
import {nextOnboardingStep} from '../src/protocol/onboarding';
import {PUBLIC_SETUP} from '../src/setup/public-config';
import {functionDefs,cancelDefs,revokeRequest,callRequest,guardRequest,roleRequest,enrollRequest,signRequest,encodeDirectGovernedSubmission,prepareDirectGovernedSubmission,submitSigned,mutateEnroll,deploy,readSetupState,confirmGoverned,receiptStatus,type SetupConfig,type Artifact} from '../src/setup/governed';
const port=8560,rpc=`http://127.0.0.1:${port}`;const chain={...sepolia,rpcUrls:{default:{http:[rpc]}}};
const sourceBlock=((await sepoliaClient().getBlockNumber())-8n).toString();
const node=spawn(foundryBinary('anvil'),['--port',String(port),'--silent','--fork-url',process.env.SEPOLIA_RPC_URL||'https://ethereum-sepolia-rpc.publicnode.com','--fork-block-number',sourceBlock,'--no-storage-caching','--gas-limit','200000000','--hardfork','osaka','--mnemonic-random','--accounts','8','--timeout','20000','--retries','1'],{stdio:['ignore','ignore','pipe']});let anvilErr='';node.stderr?.on('data',d=>{anvilErr+=String(d);});
const pc=createPublicClient({chain,cacheTime:0,transport:http(rpc,{timeout:120000,retryCount:0})}) as PublicClient;
const report:{mode:string;sourceBlock:string;checkedAt:string;steps:Record<string,unknown>[];status:string;error?:string}={mode:'local-sepolia-fork rehearsal (disposable accounts; not public evidence)',sourceBlock,checkedAt:new Date().toISOString(),steps:[],status:'RUNNING'};
const art=async(f:string,n:string):Promise<Artifact>=>{const j=JSON.parse(await readFile(`out/${f}/${n}.json`,'utf8'));return {abi:j.abi as Abi,bytecode:j.bytecode.object as Hex};};
try{
 for(let i=0;;i++){try{await pc.getChainId();break;}catch{if(i>480||node.exitCode!==null)throw new Error('Local fork did not start: '+anvilErr.slice(0,300));await new Promise(r=>setTimeout(r,250));}}
 const addrs=await createWalletClient({chain,transport:http(rpc)}).getAddresses();
 const [owner,broadcaster,recovery,t,,sec]=addrs as Address[];const localKey=generatePrivateKey(),relaySigner=privateKeyToAccount(localKey);const s=PUBLIC_SETUP.signers[1];for(const a of addrs)assert(!(await pc.getCode({address:a})),'random dev account unexpectedly has code');
 const w=(a:Address)=>createWalletClient({chain,account:a,transport:http(rpc,{timeout:120000,retryCount:0})});
 const ow=w(owner),bw=w(broadcaster);const localTc=createTestClient({chain,mode:'anvil',transport:http(rpc)});await localTc.setBalance({address:relaySigner.address,value:100_000_000_000_000_000_000n});const {network,mint,gas}=officialNetwork();
 const created=await new BasicFactory(pc,ow,mint.factory,chain,gas).cloneBlox({initialOwner:owner,broadcaster,recovery,timeLockPeriodSec:86400n},{from:owner,gas});
 const account=new BasicFactory(pc,undefined,mint.factory,chain,gas).cloneAddressFromReceipt(await pc.waitForTransactionReceipt({hash:created.hash}));assert(account);
 const cfg:SetupConfig={chain,account,owner,broadcaster,guardDefinitions:getOfficialAddress(network,'GuardControllerDefinitions') as Address,rbacDefinitions:getOfficialAddress(network,'RuntimeRBACDefinitions') as Address,uniswapFactory:uniswap.factory,uniswapRouter:uniswap.router,tokenIn:PUBLIC_SETUP.tokenIn,tokenOut:PUBLIC_SETUP.tokenOut,signers:[t,s,sec]};
 const step=(name:string,data:Record<string,unknown>)=>{report.steps.push({name,...data});console.log('✓',name);};
 const regArt=await art('PolicyRegistry.sol','PolicyRegistry'),exArt=await art('ConsentExecutor.sol','ConsentExecutor');const abis={registry:regArt.abi,executor:exArt.abi};

 const existing=JSON.parse(await readFile('evidence/governed-setup.json','utf8'));
 const c={registry:existing.steps.registry.address as Address,executor:existing.steps.executor.address as Address};
 const defs=[...functionDefs(cfg,c,abis),...cancelDefs(c,abis.executor)];
 const audit=async()=>{const b=(await pc.getBlock({blockTag:'latest'})).number;const a=await auditGovernance(pc,c.executor,c.registry,b,cfg);const st=await readSetupState(pc,cfg,c,abis);const next=nextOnboardingStep(!!st.enrolled,a.rows,a.ownerRole,a.broadcasterRole);console.log('audit',b.toString(),next,a.rows.map(r=>[r.label,r.owner,r.broadcaster]));return next;};
 const run=async(expected:string,req:ReturnType<typeof guardRequest>,next:string)=>{assert.equal(await audit(),expected);const signed=await signRequest(pc,ow,cfg,req);const prepared=await prepareDirectGovernedSubmission(pc,cfg,req,signed);const hash=await bw.sendTransaction({chain,account:broadcaster,to:prepared.to,data:prepared.data,value:prepared.value,gas:prepared.gas,gasPrice:await pc.getGasPrice()});await confirmGoverned(pc,cfg,hash,[abis.registry,abis.executor]);assert.equal(await audit(),next);step(expected,{hash,verifiedNext:next});};
 await run('guard',guardRequest(pc,cfg,defs),'role');
 await run('role',roleRequest(pc,cfg,defs),'enroll');
 await run('enroll',enrollRequest(cfg,c,abis.registry),'revoke');
 await run('revoke',revokeRequest(pc,cfg,defs.filter(d=>d.label==='PolicyRegistry.enroll')),'ready');
 const a=await auditGovernance(pc,c.executor,c.registry,await pc.getBlockNumber(),cfg);assert(a.pass);step('second treasury ready',{account,sharedRegistry:c.registry,sharedExecutor:c.executor});

 // One-time replacement of the original broadcaster using the genuine pending-operation API.
 const rotation={chain,account,owner,currentBroadcaster:broadcaster,nextBroadcaster:relaySigner.address,recovery,signers:cfg.signers};
 assert.equal((await checkRelayRotation(pc,rotation)).pendingId,null);
 const request=await prepareRelayRotationRequest(pc,rotation);const rh=await ow.sendTransaction({chain,account:owner,to:request.to,data:request.data,value:0n,gas:request.gas});assert.equal((await pc.waitForTransactionReceipt({hash:rh})).status,'success');
 const pending=await checkRelayRotation(pc,rotation);assert(pending.pendingId!==null);step('owner requested exact broadcaster replacement',{hash:rh,txId:String(pending.pendingId)});
 const signedRotation=await signRelayRotation(pc,ow,rotation);const approval=await prepareRelayRotationApproval(pc,rotation,signedRotation);
 const ah=await bw.sendTransaction({chain,account:broadcaster,to:approval.to,data:approval.data,gas:approval.gas,value:0n});await confirmGoverned(pc,cfg,ah,[abis.registry,abis.executor]);
 cfg.broadcaster=relaySigner.address;const replacementAudit=await auditGovernance(pc,c.executor,c.registry,(await pc.getBlock()).number,cfg);assert(replacementAudit.pass);
 step('existing broadcaster replaced by dedicated relay; payment roles preserved',{hash:ah,oldBroadcaster:broadcaster,newBroadcaster:relaySigner.address});
 // Pay a distinct occurrence with fresh intents and consent on the second treasury.
 const tokenAbi=parseAbi(['function deposit() payable','function transfer(address,uint256) returns(bool)','function approve(address,uint256) returns(bool)','function balanceOf(address) view returns(uint256)']);
 const call=async(req:ReturnType<typeof callRequest>)=>{const h=await submitSigned(pc,bw,cfg,req,await signRequest(pc,ow,cfg,req));await confirmGoverned(pc,cfg,h,[abis.registry,abis.executor]);return h;};
 process.env.SEPOLIA_RPC_URL=rpc;process.env.CAELIVREN_RELAY_ENABLED='1';process.env.CAELIVREN_RELAY_ACCOUNT=account;process.env.CAELIVREN_RELAY_PRIVATE_KEY=localKey;process.env.CAELIVREN_DB=':memory:';process.env.CAELIVREN_CONFIRMATIONS='1';process.env.CAELIVREN_EVIDENCE_MODE='fork';
 const {setCtxForTests}=await import('../src/server/context');
 setCtxForTests({pc,executor:c.executor,registry:c.registry,executorAbi:abis.executor,registryAbi:abis.registry,deployBlock:BigInt(sourceBlock),account,signers:cfg.signers,tokenIn:cfg.tokenIn,tokenOut:cfg.tokenOut,uniswap});
 const relay=await import('../src/server/relay'),plans=await import('../src/server/plans');
 const status=await relay.relayStatus(owner,account);assert(status.enabled);await assert.rejects(relay.relayStatus(t,account));
 step('dedicated relay enabled for exact owner and enrolled broadcaster',{account,broadcaster:relaySigner.address});
 const relayCall=async(req:ReturnType<typeof callRequest>,intentId?:Hex,operationId?:string)=>{const signed=await signRequest(pc,ow,cfg,req);const calldata=encodeDirectGovernedSubmission(cfg,req,signed);const payload={account,calldata,intentId,operationId};await assert.rejects(relay.relaySignedPayment(t,payload,'local'));const result=await relay.relaySignedPayment(owner,payload,'local');assert.equal(result.state,'CONFIRMED');assert.equal((await pc.getTransaction({hash:result.txHash})).from.toLowerCase(),relaySigner.address.toLowerCase());await assert.rejects(relay.relaySignedPayment(owner,payload,'local'));return result.txHash;};
 const business=await import('../src/server/business');const {getDb}=await import('../src/server/db');
 const workspace=await business.createBusinessWorkspace(owner,{account,name:'Disposable second treasury'}) as {id:string};
 const initial=await business.createInvoice(owner,{workspaceId:workspace.id,reference:'FORK-INVOICE',supplierName:'caelivren-supplier.eth',amountUsdc:'6'}) as {id:string};
 const schedule=await business.createSchedule(owner,{workspaceId:workspace.id,invoiceId:initial.id,nextDue:new Date(Date.now()+86400000).toISOString(),intervalDays:30}) as {id:string};
 const invoiceIds=[initial.id];
 const sourceBalance=await pc.readContract({address:cfg.tokenOut,abi:tokenAbi,functionName:'balanceOf',args:[s]});
 const ids:Hex[]=[];
 for(let occurrence=0;occurrence<1;occurrence++){
  if(occurrence===1){getDb().prepare('UPDATE business_schedules SET next_due=? WHERE id=?').run(new Date(Date.now()-1000).toISOString(),schedule.id);const due=await business.prepareDueOccurrence(owner,{workspaceId:workspace.id,scheduleId:schedule.id});const invoice=await business.reviewOccurrenceInvoice(owner,{workspaceId:workspace.id,occurrenceId:due.id}) as {id:string};invoiceIds.push(invoice.id);assert.notEqual(invoice.id,initial.id);}
  const invoiceId=invoiceIds[occurrence];const draft=await business.invoicePaymentDraft(owner,{workspaceId:workspace.id,invoiceId,amountWeth:'0.00015'});assert.equal(draft.recipient.toLowerCase(),s.toLowerCase());assert.equal(draft.floor,'6');
  const amount=SWAP.amountIn; for(const h of [await ow.writeContract({chain,account:owner,address:cfg.tokenIn,abi:tokenAbi,functionName:'deposit',value:amount}),await ow.writeContract({chain,account:owner,address:cfg.tokenIn,abi:tokenAbi,functionName:'transfer',args:[account,amount] as const})])assert.equal((await pc.waitForTransactionReceipt({hash:h})).status,'success');
  const b=await pc.getBlock(),ps=await pools(pc,cfg.uniswapFactory,cfg.tokenIn,cfg.tokenOut,b.number),hard=buildHard(account,s,cfg.tokenIn,cfg.tokenOut,ps,b.timestamp);
  const nonce=await pc.readContract({address:c.executor,abi:parseAbi(['function accountIntentNonce(address) view returns(uint256)']),functionName:'accountIntentNonce',args:[account]});
  const intentId=intentIdFor(11155111,c.executor,account,nonce);assert(!ids.includes(intentId));ids.push(intentId);
  await relayCall(callRequest('registerIntent','Register fresh occurrence',c.executor,abis.executor,'registerIntent',[hard],[]));
  await business.bindInvoiceIntent(owner,{workspaceId:workspace.id,invoiceId,intentId});
  await relayCall(callRequest('approve','Approve exact WETH input',cfg.tokenIn,tokenAbi,'approve',[c.executor,amount],[]),intentId);
  const discovered=await plans.discover(intentId,{supplierName:'caelivren-supplier.eth',amountIn:amount});assert(discovered.selectedPlanHash);const planHash=discovered.selectedPlanHash;const selected=discovered.plans.find(x=>x.planHash===planHash)!;assert(selected.required.length===1);
  await assert.rejects(plans.prepareSettle(planHash,crypto.randomUUID()));
  for(let idx=0;idx<selected.required.length;idx++){const td=await plans.consentRequest(planHash,idx);const authority=selected.required[idx].authority;const signature=await w(authority).signTypedData({account:authority,domain:td.domain,types:td.types,primaryType:td.primaryType,message:td.message});await plans.submitConsent(planHash,{delta:JSON.parse(JSON.stringify(td.message,(_k,v)=>typeof v==='bigint'?v.toString():v)),signature});}
  const prep=await plans.prepareSettle(planHash,crypto.randomUUID()) as {operationId:string;calldata:Hex;args:unknown[]};
  const {decodeFunctionData}=await import('viem');const decoded=decodeFunctionData({abi:abis.executor,data:prep.calldata});
  const before=await pc.readContract({address:cfg.tokenOut,abi:tokenAbi,functionName:'balanceOf',args:[s]});const hash=await relayCall(callRequest('settle','Settle exact reviewed occurrence',c.executor,abis.executor,'settle',decoded.args as readonly unknown[],[]),intentId,prep.operationId);plans.markSubmitted(prep.operationId,hash);
  const after=await pc.readContract({address:cfg.tokenOut,abi:tokenAbi,functionName:'balanceOf',args:[s]});
  assert(after-before>=hard.outputs[0].minAmount);assert.equal(Number(await pc.readContract({address:c.executor,abi:abis.executor,functionName:'status',args:[intentId]})),2);
  step('occurrence '+(occurrence+1)+' settled before local finality',{invoiceId,intentId,hash,measuredUsdc:(after-before).toString()});const tc=createTestClient({chain,mode:'anvil',transport:http(rpc,{timeout:300000,retryCount:0})});await tc.mine({blocks:70,interval:1});
  const paid=await business.verifyInvoicePayment(owner,{workspaceId:workspace.id,invoiceId,txHash:hash});assert.equal(paid.status,'VERIFIED');
  step('distinct occurrence '+(occurrence+1)+' settled and invoice reconciled',{invoiceId,intentId,hash,measuredUsdc:(after-before).toString(),consents:selected.required.length});
 }
 const detail=await business.workspaceDetail(workspace.id,owner);assert.equal(detail.invoices.length,1);assert.equal(detail.occurrences.length,0);
 assert((await pc.readContract({address:cfg.tokenOut,abi:tokenAbi,functionName:'balanceOf',args:[s]}))>sourceBalance);
 assert.equal(getDb().prepare("SELECT count(*) AS n FROM relay_attempts WHERE state='CONFIRMED'").get()?.n,3);report.status='PASS';
}catch(e){report.status='FAIL';report.error=(e as Error).message?.split('\n')[0]??String(e);console.error(report.error);process.exitCode=1;}finally{node.kill();await writeFile('evidence/RELAY-ROTATION-FORK.json',JSON.stringify(report,null,2)+'\n');}
