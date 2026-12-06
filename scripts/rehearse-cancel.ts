import {foundryBinary} from './foundry-bin.mjs';
/** LOCAL FORK ONLY. F4 rehearsal of cancellation and consent revocation (FR-14, T-11). It runs on a disposable fork
 *  of current Sepolia with random throwaway Anvil accounts and a fresh deployment, and sends nothing to a public
 *  network. Steps:
 *  - set up as P1 (account, guard, roles, enroll), then register an intent through the governed account;
 *  - show governed cancel is refused before it is enabled (ResourceNotFound, simulated and mined);
 *  - enable cancelIntent with one guard batch and one role batch;
 *  - through the /api/v1 services, pointed at this fork: discover, then a Treasury consent;
 *  - the Treasury burns the consent nonce; an unauthorized burn is refused; the burned consent cannot settle;
 *  - with a fresh consent stored, cancel the intent (server-prepared calldata, owner signs, broadcaster submits);
 *  - check that settlement, preparation and rediscovery are refused, and that direct EOA cancel calls fail.
 *  Output: evidence/F4-cancel-rehearsal.json (not public evidence). */
// Local-fork evidence uses one block, not Ethereum consensus finality.
process.env.CAELIVREN_CONFIRMATIONS='1';
process.env.CAELIVREN_EVIDENCE_MODE='fork';
import {spawn} from 'node:child_process';
import nodeHttp from 'node:http';
import type {AddressInfo} from 'node:net';
import {readFile,writeFile} from 'node:fs/promises';
import assert from 'node:assert/strict';
import {BaseError,ContractFunctionRevertedError,createPublicClient,createTestClient,createWalletClient,decodeFunctionData,http,parseAbi,parseEther,type Abi,type Address,type Hex,type PublicClient} from 'viem';
import {sepolia} from 'viem/chains';
import {BasicFactory,GuardController,getOfficialAddress} from '@bloxchain/sdk';
import {officialNetwork,sepoliaClient,uniswap} from '../src/adapters/bloxchain';
import {PUBLIC_SETUP} from '../src/setup/public-config';
import {functionDefs,cancelDefs,guardRequest,roleRequest,enrollRequest,callRequest,signRequest,simulateGovernedCall,submitSigned,deploy,confirmGoverned,receiptStatus,ROLES,type SetupConfig,type Artifact} from '../src/setup/governed';
import {buildHard,pools,intentIdFor,SWAP} from '../src/swap/live';
import {ENS_NAMES,ENDPOINT_KEY} from '../src/ens/config';
import {signingTypes} from '../src/protocol/signing-types';
import {hashPlan} from '../src/protocol/hashes';

const port=8557,rpc=`http://127.0.0.1:${port}`;const chain={...sepolia,rpcUrls:{default:{http:[rpc]}}};
const sourceBlock=((await sepoliaClient().getBlockNumber())-3n).toString();
process.env.SEPOLIA_RPC_URL=rpc;process.env.CAELIVREN_DB=':memory:';process.env.CAELIVREN_LOCAL_ENDPOINTS='1';
const node=spawn(foundryBinary('anvil'),['--port',String(port),'--silent','--fork-url','https://ethereum-sepolia-rpc.publicnode.com','--fork-block-number',sourceBlock,'--no-storage-caching','--gas-limit','200000000','--hardfork','osaka','--mnemonic-random','--accounts','8','--timeout','20000','--retries','2'],{stdio:['ignore','ignore','pipe']});let anvilErr='';node.stderr?.on('data',d=>{anvilErr+=String(d);});
const pc=createPublicClient({chain,transport:http(rpc,{timeout:120000,retryCount:0})}) as PublicClient;const tc=createTestClient({chain,mode:'anvil',transport:http(rpc)});
const report:{mode:string;sourceBlock:string;checkedAt:string;steps:Record<string,unknown>[];status:string;error?:string}={mode:'local-sepolia-fork rehearsal (disposable accounts and deployment; not public evidence)',sourceBlock,checkedAt:new Date().toISOString(),steps:[],status:'RUNNING'};
const step=(name:string,data:Record<string,unknown>={})=>{report.steps.push({name,...JSON.parse(JSON.stringify(data,(_k,v)=>typeof v==='bigint'?v.toString():v))});console.log('✓',name);};
const art=async(f:string,n:string):Promise<Artifact>=>{const j=JSON.parse(await readFile(`out/${f}/${n}.json`,'utf8'));return {abi:j.abi as Abi,bytecode:j.bytecode.object as Hex};};
const errName=(e:unknown)=>{const m=String((e as {shortMessage?:string;message?:string}).shortMessage??(e as Error).message??e);const k=m.match(/(NoPermission|[A-Z][A-Za-z]+\([^)]*\))/);return k?k[0]:m.replace(/https?:\/\/\S+/g,'[rpc]').slice(0,160);};
const code=async(p:Promise<unknown>)=>{try{await p;return 'OK';}catch(e){return (e as {code?:string}).code??errName(e);}};
let mf:nodeHttp.Server|null=null;
try{
 for(let i=0;;i++){try{await pc.getChainId();break;}catch{if(i>480||node.exitCode!==null)throw new Error('fork did not start: '+anvilErr.slice(0,300));await new Promise(r=>setTimeout(r,250));}}
 // ---- P1-equivalent setup with throwaway accounts
 const [owner,broadcaster,recovery,t,s,sec,stranger]=await createWalletClient({chain,transport:http(rpc)}).getAddresses() as Address[];
 const w=(a:Address)=>createWalletClient({chain,account:a,transport:http(rpc,{timeout:120000,retryCount:0})});const ow=w(owner),bw=w(broadcaster);
 const {network,mint,gas}=officialNetwork();
 const created=await new BasicFactory(pc,ow,mint.factory,chain,gas).cloneBlox({initialOwner:owner,broadcaster,recovery,timeLockPeriodSec:86400n},{from:owner,gas});
 const account=new BasicFactory(pc,undefined,mint.factory,chain,gas).cloneAddressFromReceipt(await pc.waitForTransactionReceipt({hash:created.hash}))!;assert(account);
 const cfg:SetupConfig={chain,account,owner,broadcaster,guardDefinitions:getOfficialAddress(network,'GuardControllerDefinitions') as Address,rbacDefinitions:getOfficialAddress(network,'RuntimeRBACDefinitions') as Address,uniswapFactory:uniswap.factory,uniswapRouter:uniswap.router,tokenIn:PUBLIC_SETUP.tokenIn,tokenOut:PUBLIC_SETUP.tokenOut,signers:[t,s,sec]};
 const regArt=await art('PolicyRegistry.sol','PolicyRegistry'),exArt=await art('ConsentExecutor.sol','ConsentExecutor');const abis={registry:regArt.abi,executor:exArt.abi};
 const reg=await deploy(pc,ow,cfg,regArt,[]);const ex=await deploy(pc,ow,cfg,exArt,[reg.address,cfg.uniswapFactory,cfg.uniswapRouter]);const c={registry:reg.address,executor:ex.address};
 const deployBlock=(await pc.getTransactionReceipt({hash:ex.hash})).blockNumber;
 const abisList=[regArt.abi,exArt.abi];
 const run=async(req:ReturnType<typeof guardRequest>)=>{const h=await submitSigned(pc,bw,cfg,req,await signRequest(pc,ow,cfg,req));await confirmGoverned(pc,cfg,h,abisList);return {hash:h,gasUsed:(await pc.getTransactionReceipt({hash:h})).gasUsed};};
 const defs=functionDefs(cfg,c,abis);await run(guardRequest(pc,cfg,defs));await run(roleRequest(pc,cfg,defs));await run(enrollRequest(cfg,c,regArt.abi));
 // Intent: recipient is the ENS-resolved supplier address so the server's ENS check passes.
 const b=await pc.getBlock();const poolByFee=await pools(pc,uniswap.factory,cfg.tokenIn,cfg.tokenOut,b.number!);
 const hard=buildHard(account,ENS_NAMES[1].addr,cfg.tokenIn,cfg.tokenOut,poolByFee,b.timestamp);
 const intentId=intentIdFor(11155111,ex.address,account,0n);
 await run(callRequest('registerIntent','registerIntent',ex.address,exArt.abi,'registerIntent',[hard],[]));
 // Fund and approve through impersonation (fork only) so settle simulations reach the consent checks.
 const erc=parseAbi(['function deposit() payable','function approve(address,uint256) returns(bool)']);
 await tc.impersonateAccount({address:account});await tc.setBalance({address:account,value:parseEther('1')});
 const aw=createWalletClient({chain,account,transport:http(rpc)});
 await pc.waitForTransactionReceipt({hash:await aw.writeContract({chain,account,address:cfg.tokenIn,abi:erc,functionName:'deposit',value:SWAP.amountIn})});
 await pc.waitForTransactionReceipt({hash:await aw.writeContract({chain,account,address:cfg.tokenIn,abi:erc,functionName:'approve',args:[ex.address,SWAP.amountIn]})});
 await tc.stopImpersonatingAccount({address:account});
 step('Setup as P1 with throwaway accounts: account, guard, roles, enroll; governed registerIntent; account funded (fork)',{account,executor:ex.address,intentId});

 // ---- Governed cancel before it is enabled
 const cdefs=cancelDefs(c,exArt.abi);
 const cancel0=callRequest('cancel','cancelIntent',ex.address,exArt.abi,'cancelIntent',[intentId],[]);const cancel0s=await signRequest(pc,ow,cfg,cancel0);
 const sim0=await simulateGovernedCall(pc,cfg,cancel0s,broadcaster);assert.equal(sim0,'ResourceNotFound'); // function not registered in the guard yet
 const mined0=await receiptStatus(pc,await submitSigned(pc,bw,cfg,cancel0,cancel0s,{expectRevert:true,gas:30_000_000n}));assert.equal(mined0.status,'reverted');
 step('Before enabling: owner-signed governed cancelIntent is refused (ResourceNotFound: not registered in the guard; mined revert on fork)',{simulation:sim0,receipt:mined0.status});
 const direct=async(from:Address,fn:string,args:unknown[])=>{try{await pc.simulateContract({address:ex.address,abi:exArt.abi,functionName:fn,args,account:from} as never);return 'OK';}catch(e){if(e instanceof BaseError){const r=e.walk(x=>x instanceof ContractFunctionRevertedError) as ContractFunctionRevertedError|null;if(r?.data?.errorName)return r.data.errorName;const raw=(r as unknown as {raw?:Hex}|null)?.raw;if(raw)return `raw ${raw.slice(0,10)}`;}return errName(e);}};
 const dB=await direct(broadcaster,'cancelIntent',[intentId]),dO=await direct(owner,'cancelIntent',[intentId]);
 assert.match(dB,/WrongAccount/);assert.match(dO,/WrongAccount/);
 step('Direct cancelIntent from the broadcaster or owner EOA is refused by the executor (eth_call)',{broadcaster:dB,owner:dO});

 // ---- Enable cancel: one guard batch + one role batch
 const gEnable=await run(guardRequest(pc,cfg,cdefs,'cancelGuard'));const rEnable=await run(roleRequest(pc,cfg,cdefs,'cancelRole'));
 const g=new GuardController(pc,undefined,account,chain);
 const has=async(role:Hex,who:Address)=>((await g.getActiveRolePermissions(role,who)) as {functionSelector:string}[]).some(x=>x.functionSelector.toLowerCase()===cdefs[0].selector.toLowerCase());
 assert(await has(ROLES.OWNER_ROLE,owner));assert(await has(ROLES.BROADCASTER_ROLE,owner));
 step('Enable governed cancel: guard batch (register cancelIntent, whitelist executor) + role batch (OWNER sign, BROADCASTER execute)',{selector:cdefs[0].selector,guardForkGas:gEnable.gasUsed,roleForkGas:rEnable.gasUsed});

 // ---- Server services against this fork
 const {setCtxForTests}=await import('../src/server/context');
 setCtxForTests({pc,executor:ex.address,registry:reg.address,executorAbi:exArt.abi,registryAbi:regArt.abi,deployBlock,account,signers:[t,s,sec],tokenIn:cfg.tokenIn,tokenOut:cfg.tokenOut,uniswap});
 const S=await import('../src/server/plans');const {getIntent}=await import('../src/server/intents');
 // Supplier manifest served locally; the fork's ENS record points at it.
 mf=nodeHttp.createServer((_q,r)=>{r.writeHead(200,{'content-type':'application/json'});r.end(JSON.stringify({schema:'caelivren.supplier-manifest.v1',name:'caelivren-supplier.eth',supplier:ENS_NAMES[1].addr,chainId:11155111,acceptedOutputTokens:[cfg.tokenOut],acceptedFeeTiers:[500,3000]}));});
 await new Promise<void>(r=>mf!.listen(0,'127.0.0.1',r));const mfUrl=`http://127.0.0.1:${(mf.address() as AddressInfo).port}/m`;
 const dns=('0x'+['caelivren-supplier','eth'].map(l=>l.length.toString(16).padStart(2,'0')+Buffer.from(l).toString('hex')).join('')+'00') as Hex;
 const ensOwner='0x6A1eF9a9BEd3416FcECB75e0F7E6C210B2Ab493f' as Address;await tc.impersonateAccount({address:ensOwner});await tc.setBalance({address:ensOwner,value:parseEther('1')});
 await pc.waitForTransactionReceipt({hash:await createWalletClient({chain,account:ensOwner,transport:http(rpc)}).writeContract({chain,account:ensOwner,address:'0x8163665CF1226F43846001b3a7C35988750901Ce',abi:parseAbi(['function setText(bytes,string,string)']),functionName:'setText',args:[dns,ENDPOINT_KEY,mfUrl]})});
 const d=await S.discover(intentId,{supplierName:'caelivren-supplier.eth'});const sel=d.selectedPlanHash!;assert(sel);
 const consent=async()=>{const td=await S.consentRequest(sel,0);const sig=await w(t).signTypedData({account:t,domain:td.domain,types:{ConsentDelta:signingTypes.ConsentDelta},primaryType:'ConsentDelta',message:td.message});const wire=JSON.parse(JSON.stringify(td.message,(_k,v)=>typeof v==='bigint'?v.toString():v));const r=await S.submitConsent(sel,{delta:wire,signature:sig});return {...r,message:td.message,sig};};
 const c1=await consent();assert.equal(c1.stored,true);assert.equal((await S.preflight(sel)).ready,true);
 step('Server (pointed at this fork): discover, Treasury consent stored, preflight ready',{planHash:sel,digest:c1.digest});

 // ---- Burn the consent nonce
 const unauth=await direct(s,'burnNonce',[c1.message.policyId,c1.message.nonce]);assert.match(unauth,/WrongAccount/);
 const bp=await S.prepareBurn(sel,c1.digest as Hex,crypto.randomUUID()) as {operationId:string;calldata:Hex;target:Address;from:Address};
 assert.equal(bp.from.toLowerCase(),t.toLowerCase());assert.equal(decodeFunctionData({abi:exArt.abi,data:bp.calldata}).functionName,'burnNonce');
 const bh=await w(t).sendTransaction({chain,account:t,to:bp.target,data:bp.calldata});await pc.waitForTransactionReceipt({hash:bh});
 S.markSubmitted(bp.operationId,bh);const bop=await S.getOperation(bp.operationId);assert.equal(bop.status,'CONFIRMED');
 const pfB=await S.preflight(sel);assert.equal(pfB.ready,false);
 const onchain=await (async()=>{const {simulateSettle}=await import('../src/swap/live');const {loadPlan}=S;const {env}=loadPlan(sel);return simulateSettle(pc,ex.address,exArt.abi,account,[env.plan,env.refs,env.quote,[{delta:c1.message,signature:c1.sig}]]);})();
 assert.equal(onchain,'NonceUsed');
 assert.equal(await code(S.prepareBurn(sel,c1.digest as Hex,crypto.randomUUID())),'NONCE_CONFLICT');
 step('Burn: non-authority burnNonce refused (WrongAccount); Treasury burns via server-prepared tx → CONFIRMED (NonceBurned); preflight no longer ready; settle with the burned consent → NonceUsed; second burn refused',{unauthorized:unauth,burnTx:bh,operation:bop.status,preflightAfter:pfB.result,settleWithBurned:onchain});

 // ---- Fresh consent, then cancel the intent through the governed account
 const c2=await consent();assert.equal(c2.stored,true);assert.equal((await S.preflight(sel)).ready,true);
 const key=crypto.randomUUID();const cp=await S.prepareCancel(intentId,key) as {operationId:string;calldata:Hex;target:Address;account:Address};
 assert.equal((await S.prepareCancel(intentId,key) as {operationId:string}).operationId,cp.operationId);
 const dec=decodeFunctionData({abi:exArt.abi,data:cp.calldata});assert.equal(dec.functionName,'cancelIntent');assert.equal((dec.args as Hex[])[0],intentId);
 const creq=callRequest('cancel','cancelIntent',cp.target,exArt.abi,'cancelIntent',dec.args as readonly unknown[],[]);const cs=await signRequest(pc,ow,cfg,creq);
 assert.equal(await simulateGovernedCall(pc,cfg,cs,broadcaster),'OK');
 const ch=await submitSigned(pc,bw,cfg,creq,cs);await confirmGoverned(pc,cfg,ch,abisList);
 S.markSubmitted(cp.operationId,ch);const cop=await S.getOperation(cp.operationId);assert.equal(cop.status,'CONFIRMED');
 assert.equal((await getIntent(intentId)).status,'CANCELLED');
 step('Cancel: fresh consent stored and preflight ready; server-prepared cancelIntent (same key → same op) signed by owner, submitted by broadcaster → CONFIRMED (IntentCancelled); intent CANCELLED',{cancelTx:ch,forkGas:(await pc.getTransactionReceipt({hash:ch})).gasUsed,operation:cop.status});
 const {env}=S.loadPlan(sel);const {simulateSettle}=await import('../src/swap/live');
 const afterSim=await simulateSettle(pc,ex.address,exArt.abi,account,[env.plan,env.refs,env.quote,[{delta:c2.message,signature:c2.sig}]]);assert.equal(afterSim,'IntentInactive');
 const prepAfter=await code(S.prepareSettle(sel,crypto.randomUUID()));assert.equal(prepAfter,'ALREADY_SETTLED');
 const discAfter=await code(S.discover(intentId,{supplierName:'caelivren-supplier.eth'}));assert.equal(discAfter,'ALREADY_SETTLED');
 const cancelAgain=await code(S.prepareCancel(intentId,crypto.randomUUID()));assert.equal(cancelAgain,'ALREADY_SETTLED');
 const planRow=await S.getPlan(sel);assert.equal(planRow.status,'STALE');
 assert.equal(hashPlan(env.plan,11155111,ex.address),sel);
 step('After cancel: settle with a valid consent → IntentInactive; prepare settle, rediscover and cancel again refused; plan STALE',{settle:afterSim,prepareSettle:prepAfter,discover:discAfter,cancelAgain,plan:planRow.status});
 const trail=S.auditTrail({intentId}).map(e=>e.category);for(const k of ['discover','consent','burn-prepared','cancel-prepared','operation-submitted','operation'])assert(trail.includes(k),k);
 step('Audit trail for the intent',{categories:trail});
 report.status='PASS';
}catch(e){report.status='FAIL';report.error=String((e as Error).stack??e).slice(0,1500);console.error(report.error);}
finally{mf?.close();node.kill('SIGTERM');await writeFile(process.argv[2]??'evidence/F4-cancel-rehearsal.json',JSON.stringify(report,null,2)+'\n');console.log(report.status);process.exit(report.status==='PASS'?0:1);}
