/** Read-only F4 recovery. No wallet client, signing, gas overrides or transaction submission. */
import {readFile,writeFile} from 'node:fs/promises';
import assert from 'node:assert/strict';
import {createPublicClient,http,decodeEventLog,formatEther,type Abi,type Hex} from 'viem';
import {sepolia} from 'viem/chains';
import {GuardController,assertInnerSuccess,ABIS,ALL_ERROR_ABI,inspectAccount,getOfficialAddress} from '@bloxchain/sdk';
import {PUBLIC_SETUP as S} from '../src/setup/public-config';
import {ROLES,cancelDefs,roleRequest,type SetupConfig} from '../src/setup/governed';
import {officialNetwork,uniswap} from '../src/adapters/bloxchain';
import {readCancelState} from '../src/setup/cancel-state';
const c=createPublicClient({chain:sepolia,transport:http(process.env.SEPOLIA_RPC_URL??'https://sepolia.gateway.tenderly.co',{timeout:15000,retryCount:1})});
const live=JSON.parse(await readFile('evidence/F4-cancel-live.json','utf8'));
const deploy=JSON.parse(await readFile('evidence/governed-setup.json','utf8'));
const executor=deploy.steps.executor.address;
const hash='0xf133439532da17ba7cd7963edc81597faa53c024dfc79a817c4ab0bd2edb4f62' as Hex;
assert.equal(live.steps.enableCancelGuard.transactionHash,hash,'Full recovery hash must match saved evidence');
assert.equal(await c.getChainId(),11155111);
const start=await c.getBlockNumber();
const [t,r,account]=await Promise.all([c.getTransaction({hash}),c.getTransactionReceipt({hash}),inspectAccount(c,S.account)]);
const eq=(a:string,b:string)=>assert.equal(a.toLowerCase(),b.toLowerCase());
eq(t.from,S.broadcaster);eq(t.to!,S.account);assert.equal(t.value,0n);assert.equal(t.input.slice(0,10),'0xc696bdee');assert.equal(r.status,'success');
assert.equal((await c.getBlock({blockNumber:r.blockNumber})).hash,r.blockHash,'Receipt must be canonical');
assert(account.isAccount);eq(account.checks.owner!,S.owner);
const abi=[...Object.values(ABIS as Record<string,Abi>).flat(),...ALL_ERROR_ABI] as Abi;
const outcomes=assertInnerSuccess(r,{address:S.account,abi});
assert(outcomes.length>0,'Do not accept absence of terminal inner events');assert(outcomes.every(o=>o.statusName==='COMPLETED'));
const g=new GuardController(c,undefined,S.account,sepolia);
const [state,schema,ownerWallets,broadcasterWallets,broadcasters,recovery]=await Promise.all([
 readCancelState(c,S.account,S.owner,executor,'0xd55f960d'),g.getFunctionSchema('0xd55f960d',S.owner),
 g.getAuthorizedWallets(ROLES.OWNER_ROLE,S.owner),g.getAuthorizedWallets(ROLES.BROADCASTER_ROLE,S.owner),g.getBroadcasters(),g.getRecovery()]);
assert(state.registered&&state.executorOnly);assert(ownerWallets.some(a=>a.toLowerCase()===S.owner.toLowerCase()));assert(broadcasterWallets.some(a=>a.toLowerCase()===S.broadcaster.toLowerCase()));eq(recovery,S.recovery);
const wallets=await Promise.all([S.owner,S.broadcaster,S.signers[0]].map(async address=>{const [balance,nonce,pendingNonce]=await Promise.all([c.getBalance({address}),c.getTransactionCount({address,blockTag:'latest'}),c.getTransactionCount({address,blockTag:'pending'})]);return {address,balanceEth:formatEther(balance),nonce,pendingNonce,pending:pendingNonce>nonce};}));
const exAbi=JSON.parse(await readFile('out/ConsentExecutor.sol/ConsentExecutor.json','utf8')).abi as Abi;
const burn=live.steps.storeConsent;
const [intentStatus,usedNonce]=await Promise.all([c.readContract({address:executor,abi:exAbi,functionName:'status',args:[live.steps.registerIntent2.intentId]}),c.readContract({address:executor,abi:exAbi,functionName:'usedNonce',args:[burn.policyId,S.signers[0],BigInt(burn.nonce)]})]);
const events=r.logs.map(l=>{try{return {address:l.address,...decodeEventLog({abi,data:l.data,topics:l.topics})};}catch{return {address:l.address,topics:l.topics,data:l.data};}});
const {network}=officialNetwork();
const cfg:SetupConfig={...S,chain:sepolia,guardDefinitions:getOfficialAddress(network,'GuardControllerDefinitions'),rbacDefinitions:getOfficialAddress(network,'RuntimeRBACDefinitions'),uniswapFactory:uniswap.factory,uniswapRouter:uniswap.router};
const nextRequest=roleRequest(c,cfg,cancelDefs({registry:deploy.steps.registry.address,executor},exAbi),'cancelRole');
// Inner batch simulation only: eth_call uses the account as sender. This is not proof of the unsigned outer meta-transaction.
const innerSimulation=await c.call({account:S.account,to:S.account,data:`${nextRequest.executionSelector}${nextRequest.executionParams.slice(2)}`});
const nextApproval={step:'7b',chainId:11155111,owner:S.owner,broadcaster:S.broadcaster,value:'0',request:nextRequest,innerSimulation:{status:'success',result:innerSimulation.data??'0x',scope:'Inner role batch only; account as eth_call sender. Outer signed meta-transaction must be simulated after user approval.'},approval:'Not requested or signed. Requires explicit user approval before any wallet request. Re-read chain state and estimate current fees; historical gas settings are not approval.'};
const result={checkedAt:new Date().toISOString(),mode:'read-only public Sepolia; no signatures or transactions',chainId:11155111,readBlocks:{start,end:await c.getBlockNumber()},transactionHash:hash,receipt:{status:r.status,blockNumber:r.blockNumber,blockHash:r.blockHash,from:t.from,to:t.to,gasUsed:r.gasUsed},innerOutcomes:outcomes,events,account,nextApproval,configuredRoles:{ownerWallets,broadcasterWallets,broadcasters,recovery},cancelIntent:{...state,schema},wallets,intent:{id:live.steps.registerIntent2.intentId,status:['NONE','ACTIVE','SETTLED','CANCELLED'][Number(intentStatus)]},burnedNonce:{policyId:burn.policyId,nonce:burn.nonce,usedNonce},next:!state.owner||!state.broadcaster?'7b pending: owner signs scoped role batch, broadcaster submits, only after user approval and fresh simulation':'Recheck cancellation operation before any new transaction'};
const json=JSON.stringify(result,(_k,v)=>typeof v==='bigint'?v.toString():v,2)+'\n';
await writeFile('evidence/F4-resume-verification.json',json);console.log(json);
