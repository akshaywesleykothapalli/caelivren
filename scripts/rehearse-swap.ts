import {foundryBinary} from './foundry-bin.mjs';
/** LOCAL FORK ONLY. Rehearses src/swap/live.ts against a disposable fork of current Sepolia, impersonating the real
 *  governed account (anvil_impersonateAccount) instead of governed meta-transactions. The real Treasury key is not
 *  available, so consent-requiring plans are only checked for refusal; the success path uses a zero-consent plan.
 *  Sends nothing to a public network; fork results are not public settlement evidence. */
import {spawn} from 'node:child_process';
import {readFile,writeFile} from 'node:fs/promises';
import assert from 'node:assert/strict';
import {createPublicClient,createTestClient,createWalletClient,http,parseAbi,parseEther,type Abi,type Address,type Hex,type PublicClient} from 'viem';
import {sepolia} from 'viem/chains';
import {privateKeyToAccount,generatePrivateKey} from 'viem/accounts';
import {sepoliaClient,uniswap} from '../src/adapters/bloxchain';
import {PUBLIC_SETUP as S} from '../src/setup/public-config';
import {readPolicies,pools,buildHard,intentIdFor,candidates,select,deltaFor,simulateSettle,SWAP} from '../src/swap/live';
import {domain,hashPlan,policyId} from '../src/protocol/hashes';
import {signingTypes} from '../src/protocol/signing-types';
const port=8553,rpc=`http://127.0.0.1:${port}`;const chain={...sepolia,rpcUrls:{default:{http:[rpc]}}};
const sourceBlock=(await sepoliaClient().getBlockNumber()).toString();
const node=spawn(foundryBinary('anvil'),['--port',String(port),'--silent','--fork-url',process.env.SEPOLIA_RPC_URL||'https://ethereum-sepolia-rpc.publicnode.com','--fork-block-number',sourceBlock,'--no-storage-caching','--gas-limit','200000000','--hardfork','osaka','--timeout','20000','--retries','1'],{stdio:['ignore','ignore','pipe']});let err='';node.stderr?.on('data',d=>{err+=String(d);});
const pc=createPublicClient({chain,transport:http(rpc,{timeout:120000,retryCount:0})}) as PublicClient;
const tc=createTestClient({chain,mode:'anvil',transport:http(rpc)});
const report:{mode:string;sourceBlock:string;checkedAt:string;steps:Record<string,unknown>[];status:string;error?:string}={mode:'local-sepolia-fork rehearsal, impersonated account (not public evidence)',sourceBlock,checkedAt:new Date().toISOString(),steps:[],status:'RUNNING'};
const step=(name:string,data:Record<string,unknown>={})=>{report.steps.push({name,...data});console.log('✓',name);};
const j=(v:unknown)=>JSON.parse(JSON.stringify(v,(_k,x)=>typeof x==='bigint'?x.toString():x));
try{
 for(let i=0;;i++){try{await pc.getChainId();break;}catch{if(i>480||node.exitCode!==null)throw new Error('fork did not start: '+err.slice(0,300));await new Promise(r=>setTimeout(r,250));}}
 const ev=JSON.parse(await readFile('evidence/governed-setup.json','utf8'));const registry=ev.steps.registry.address as Address,executor=ev.steps.executor.address as Address;
 const regAbi=JSON.parse(await readFile('out/PolicyRegistry.sol/PolicyRegistry.json','utf8')).abi as Abi,exAbi=JSON.parse(await readFile('out/ConsentExecutor.sol/ConsentExecutor.json','utf8')).abi as Abi;
 const erc=parseAbi(['function deposit() payable','function approve(address,uint256) returns(bool)','function balanceOf(address) view returns(uint256)','function allowance(address,address) view returns(uint256)']);
 const acct=S.account as Address;await tc.impersonateAccount({address:acct});await tc.setBalance({address:acct,value:parseEther('1')});
 const aw=createWalletClient({chain,account:acct,transport:http(rpc)});
 const send=async(address:Address,abi:Abi,functionName:string,args:unknown[]=[],value?:bigint)=>{const h=await aw.writeContract({chain,account:acct,address,abi,functionName,args,value} as never);const r=await pc.waitForTransactionReceipt({hash:h});assert.equal(r.status,'success',functionName);return r;};
 await send(S.tokenIn,erc as Abi,'deposit',[],SWAP.absoluteMaxInput);step('Impersonated account wraps 0.0002 WETH (fork only)');
 const b=await pc.getBlock();const {policies,root}=await readPolicies(pc,registry,regAbi,acct,b.number!);const poolByFee=await pools(pc,uniswap.factory,S.tokenIn,S.tokenOut,b.number!);
 const recipient=S.signers[1] as Address;const hard=buildHard(acct,recipient,S.tokenIn,S.tokenOut,poolByFee,b.timestamp);
 const nonce=await pc.readContract({address:executor,abi:exAbi,functionName:'accountIntentNonce',args:[acct]}) as bigint;const intentId=intentIdFor(11155111,executor,acct,nonce);
 await send(executor,exAbi,'registerIntent',[hard]);assert.equal(await pc.readContract({address:executor,abi:exAbi,functionName:'status',args:[intentId]}),1);step('registerIntent with the live hard constraints',{intentId,hard:j(hard)});
 await send(S.tokenIn,erc as Abi,'approve',[executor,SWAP.amountIn]);step('approve executor for exactly amountIn',{amountIn:SWAP.amountIn.toString()});
 const {evaluated,block}=await candidates(pc,{chainId:11155111,executor,router:uniswap.router,quoter:uniswap.quoter,intentId,hard,policies,root,poolByFee,tokenOut:S.tokenOut});
 const chosen=select(evaluated);assert(chosen,'no eligible candidate');
 step('Deterministic candidates and frontier',{block:block.number.toString(),candidates:evaluated.map(c=>({id:c.id,quotedOut:c.quote.quotedAmountOut.toString(),minOut:c.plan.minAmountOut.toString(),status:c.paretoStatus,hard:c.hardRejections,required:c.required.map(r=>({kind:r.kind,authority:r.authority,old:r.oldValue.toString(),new:r.newValue.toString()}))})),selected:chosen.id});
 const refs=[1,2,3].map(d=>({policyId:policyId(acct,d),version:[policies.treasury,policies.supplier,policies.security][d-1].version}));
 const onchain=await pc.readContract({address:executor,abi:exAbi,functionName:'preview',args:[chosen.plan,refs,chosen.quote]}) as {kind:number;authority:Address;oldValue:bigint;newValue:bigint}[];
 assert.deepEqual(onchain.map(a=>[a.kind,a.authority.toLowerCase(),a.oldValue,a.newValue]),chosen.required.map(a=>[a.kind,a.authority.toLowerCase(),a.oldValue,a.newValue]));
 step('On-chain preview equals solver atoms',{atoms:j(onchain)});
 const planHashLocal=hashPlan(chosen.plan,11155111,executor),planHashChain=await pc.readContract({address:executor,abi:exAbi,functionName:'hashPlan',args:[chosen.plan]});assert.equal(planHashLocal,planHashChain);step('Plan hash: TypeScript equals contract',{planHash:planHashLocal});
 const args=(d:unknown[])=>[chosen.plan,refs,chosen.quote,d];
 const r1=await simulateSettle(pc,executor,exAbi,acct,args([]));assert.equal(r1,'MissingDelta');
 const now=(await pc.getBlock()).timestamp;const delta=deltaFor(chosen.required[0],chosen.plan,11155111,executor,now,1n);
 const stranger=privateKeyToAccount(generatePrivateKey());const badSig=await stranger.signTypedData({domain:domain(11155111,executor),types:{ConsentDelta:signingTypes.ConsentDelta},primaryType:'ConsentDelta',message:delta});
 const r2=await simulateSettle(pc,executor,exAbi,acct,args([{delta,signature:badSig}]));assert.equal(r2,'InvalidSignature');
 const otherPlan={...chosen.plan,minAmountOut:chosen.plan.minAmountOut-1n};const r3=await simulateSettle(pc,executor,exAbi,acct,[otherPlan,refs,chosen.quote,[{delta,signature:badSig}]]);
 const r4=await simulateSettle(pc,executor,exAbi,acct,args([{delta:{...delta,newValue:delta.newValue+1n},signature:badSig}]));assert.equal(r4,'InvalidDelta');
 step('Refusals before any consent',{noDelta:r1,wrongSigner:r2,mutatedPlanSameDelta:r3,mutatedDeltaValue:r4});
 // Success path with a zero-consent plan on a second intent (fee 3000, amountIn = Treasury maxInput, 1 USDC floor).
 const hard2={...hard,absoluteMaxInput:policies.treasury.maxInput,outputs:[{token:S.tokenOut,minAmount:1_000_000n}],deadline:now+3600n};
 const id2=intentIdFor(11155111,executor,acct,nonce+1n);await send(executor,exAbi,'registerIntent',[hard2]);
 const {quoteZero}=await (async()=>{const q=await pc.simulateContract({address:uniswap.quoter,abi:parseAbi(['function quoteExactInputSingle((address tokenIn,address tokenOut,uint256 amountIn,uint24 fee,uint160 sqrtPriceLimitX96) p) returns(uint256,uint160,uint32,uint256)']),functionName:'quoteExactInputSingle',args:[{tokenIn:S.tokenIn,tokenOut:S.tokenOut,amountIn:policies.treasury.maxInput,fee:3000,sqrtPriceLimitX96:0n}]});return {quoteZero:q.result[0]};})();
 const bb=await pc.getBlock();const {hashHard,hashQuote,swapData,labelHash}=await import('../src/protocol/hashes');const {keccak256}=await import('viem');
 const q2={pool:poolByFee[3000],amountIn:policies.treasury.maxInput,quotedAmountOut:quoteZero,blockNumber:bb.number!,blockHash:bb.hash!,validUntil:bb.timestamp+600n};
 const p2={intentId:id2,account:acct,recipient,tokenIn:S.tokenIn,tokenOut:S.tokenOut,amountIn:policies.treasury.maxInput,minAmountOut:quoteZero*99n/100n,fee:3000,sqrtPriceLimitX96:0n,router:uniswap.router,pool:poolByFee[3000],callDataHash:'0x' as Hex,policyRoot:root,hardConstraintsHash:hashHard(hard2),quoteHash:hashQuote(q2),quoteBlock:bb.number!,deadline:bb.timestamp+600n,planNonce:labelHash('fork-zero-consent')};p2.callDataHash=keccak256(swapData(p2));
 await send(S.tokenIn,erc as Abi,'approve',[executor,p2.amountIn]);
 const usdc=parseAbi(['function balanceOf(address) view returns(uint256)']);const before=await pc.readContract({address:S.tokenOut,abi:usdc,functionName:'balanceOf',args:[recipient]});
 assert.equal(await simulateSettle(pc,executor,exAbi,acct,[p2,refs,q2,[]]),'OK');const rc=await send(executor,exAbi,'settle',[p2,refs,q2,[]]);
 const after=await pc.readContract({address:S.tokenOut,abi:usdc,functionName:'balanceOf',args:[recipient]});assert(after-before>=p2.minAmountOut);
 assert.equal(await pc.readContract({address:executor,abi:exAbi,functionName:'status',args:[id2]}),2);
 assert.equal(await pc.readContract({address:S.tokenIn,abi:erc as Abi,functionName:'allowance',args:[executor,uniswap.router]}),0n);
 const replay=await simulateSettle(pc,executor,exAbi,acct,[p2,refs,q2,[]]);assert.equal(replay,'IntentInactive');
 step('Zero-consent settle succeeds; replay refused',{recipientUsdcDelta:(after-before).toString(),minOut:p2.minAmountOut.toString(),gasUsed:rc.gasUsed.toString(),replay});
 report.status='PASS';
}catch(e){report.status='FAIL';report.error=String((e as Error).stack??e).slice(0,1200);console.error(report.error);}
finally{node.kill('SIGTERM');await writeFile('evidence/P3-swap-rehearsal.json',JSON.stringify(j(report),null,2)+'\n');console.log(report.status);process.exit(report.status==='PASS'?0:1);}
