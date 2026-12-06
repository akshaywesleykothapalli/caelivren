/** Optional local Sepolia broadcaster. No owner/authority keys, no background worker or generic transaction API. */
import {ABIS,type MetaTransaction} from '@bloxchain/sdk';
import {createWalletClient,decodeFunctionData,getAddress,isAddress,keccak256,http,parseAbi,zeroAddress,type Abi,type Address,type Hex} from 'viem';
import {privateKeyToAccount} from 'viem/accounts';
import {sepolia} from 'viem/chains';
import {ctx,rpc} from './context';
import {ApiError} from './errors';
import {inspectTreasury} from './treasury-config';
import {getIntent} from './intents';
import {callRequest,prepareDirectGovernedSubmission,confirmGoverned,encodeDirectGovernedSubmission,MAX_META_GAS_PRICE,type SetupConfig} from '../setup/governed';
import {getDb,now,tx} from './db';
import {PUBLIC_SETUP} from '../setup/public-config';
import {isProtectedWallet} from '../wallet/testnet';
import type {HardConstraints} from '../protocol/types';
const abi=(ABIS as unknown as Record<string,Abi>).GuardController;
const tokenAbi=parseAbi(['function approve(address spender,uint256 amount) returns(bool)']);
const MAX_INPUT=200_000_000_000_000n,MAX_FEE=1_000_000_000_000_000n,DAILY_FEE=3_000_000_000_000_000n;
async function feeBudget(){
 // Local fork gas pricing is not predictive of Sepolia; the wider disposable budget cannot be used with a non-loopback RPC.
 const rpcUrl=process.env.SEPOLIA_RPC_URL;
 if(process.env.CAELIVREN_EVIDENCE_MODE==='fork'&&rpcUrl){try{const u=new URL(rpcUrl);if(u.protocol==='http:'&&['127.0.0.1','localhost','[::1]'].includes(u.hostname)){const node=await ctx().pc.request({method:'anvil_nodeInfo'} as never);if(node)return {perTx:1_000_000_000_000_000_000n,daily:3_000_000_000_000_000_000n};}}catch{}}
 return {perTx:MAX_FEE,daily:DAILY_FEE};
}
const eq=(a:string,b:string)=>a.toLowerCase()===b.toLowerCase();
const unavailable=()=>new ApiError('GOVERNANCE_UNAVAILABLE','A dedicated local Sepolia relay is not configured for this treasury.');
function signerFor(account:Address){
 if(process.env.CAELIVREN_RELAY_ENABLED!=='1'||!process.env.CAELIVREN_RELAY_ACCOUNT||!eq(process.env.CAELIVREN_RELAY_ACCOUNT,account))throw unavailable();
 const key=process.env.CAELIVREN_RELAY_PRIVATE_KEY;
 if(!key||!/^0x[0-9a-fA-F]{64}$/.test(key))throw unavailable();
 let signer;try{signer=privateKeyToAccount(key as Hex);}catch{throw unavailable();}
 // Never import an existing demo role key. A new test-only broadcaster must be enrolled separately.
 if(isProtectedWallet(signer.address)||[PUBLIC_SETUP.owner,PUBLIC_SETUP.broadcaster,PUBLIC_SETUP.recovery,...PUBLIC_SETUP.signers].some(a=>eq(a,signer.address)))throw unavailable();
 return signer;
}
function address(raw:unknown){if(typeof raw!=='string'||!isAddress(raw))throw new ApiError('INVALID_SCHEMA','Valid treasury address required.');return getAddress(raw);}
export async function relayStatus(actor:Address,raw:unknown){
 const account=address(raw);
 if(process.env.CAELIVREN_RELAY_ENABLED!=='1')return {enabled:false,note:'Optional test-only relay not configured. Wallet submission remains available.'};
 const signer=signerFor(account),scope=await inspectTreasury(account);
 if(!eq(actor,scope.owner))throw new ApiError('AUTHORITY_MISMATCH','Only the current owner may request a relay.');
 if(!eq(signer.address,scope.broadcaster))return {enabled:false,candidate:signer.address,account,currentBroadcaster:scope.broadcaster,note:'Dedicated relay wallet is provisioned; one-time broadcaster replacement is required.'};
 const latest=getDb().prepare('SELECT state,tx_hash,created_at FROM relay_attempts WHERE governed_account=? ORDER BY created_at DESC LIMIT 1').get(account.toLowerCase())??null;return {enabled:true,account,broadcaster:signer.address,latest,note:'Explicit owner-signed exact operations only. No unattended signing or payment scheduling.'};
}
function decodeMeta(data:unknown):{raw:Hex;meta:MetaTransaction}{
 if(typeof data!=='string'||!/^0x[0-9a-fA-F]+$/.test(data)||data.length>96_000||data.length%2!==0)throw new ApiError('INVALID_SCHEMA','Invalid signed governed calldata.');
 try{const d=decodeFunctionData({abi,data:data as Hex});if(d.functionName!=='requestAndApproveExecution'||d.args?.length!==1)throw Error();return {raw:data as Hex,meta:d.args[0] as MetaTransaction};}catch{throw new ApiError('INVALID_SCHEMA','Only the exact governed execution handler is supported.');}
}
export async function relaySignedPayment(actor:Address,input:Record<string,unknown>,sessionId:string){
 const account=address(input.account),signer=signerFor(account),c=ctx();
 const scope=await inspectTreasury(account);
 if(!eq(actor,scope.owner)||!eq(signer.address,scope.broadcaster))throw new ApiError('AUTHORITY_MISMATCH','Relay requires the current owner and dedicated enrolled broadcaster.');
 const {raw,meta}=decodeMeta(input.calldata),p=meta.txRecord.params,m=meta.params,payment=meta.txRecord.payment;
 if(!eq(m.signer,scope.owner)||!eq(m.handlerContract,account)||!eq(m.handlerSelector,raw.slice(0,10))||BigInt(m.chainId)!==11155111n||!eq(p.requester,scope.broadcaster)||p.value!==0n||payment.nativeTokenAmount!==0n||payment.erc20TokenAmount!==0n)throw new ApiError('AUTHORITY_MISMATCH','Signed request contains an unexpected signer, target, chain or payment.');
 const inner=(p.executionSelector+p.executionParams.slice(2)) as Hex;let req;
 if(eq(p.target,c.tokenIn)){
  const decoded=decodeFunctionData({abi:tokenAbi,data:inner});const [spender,amount]=decoded.args;
  if(!eq(spender,c.executor)||amount<=0n||amount>MAX_INPUT||typeof input.intentId!=='string')throw new ApiError('HARD_CONSTRAINT','Approval must reference a registered bounded intent and exact executor.');
  const i=await getIntent(input.intentId as Hex);
  if(i.status!=='ACTIVE'||!eq(i.account,account)||!eq(i.hard.tokenIn,c.tokenIn)||amount>i.hard.absoluteMaxInput)throw new ApiError('HARD_CONSTRAINT','Approval exceeds registered intent bounds.');
  req=callRequest('approve','Approve exact executor input',c.tokenIn,tokenAbi,'approve',[spender,amount],[]);
 }else if(eq(p.target,c.executor)){
  const decoded=decodeFunctionData({abi:c.executorAbi,data:inner});
  if(decoded.functionName==='registerIntent'){
   const hard=decoded.args?.[0] as HardConstraints;
   if(!hard||!eq(hard.account,account)||!eq(hard.recipient,scope.signers[1])||!eq(hard.tokenIn,c.tokenIn)||hard.absoluteMaxInput<=0n||hard.absoluteMaxInput>MAX_INPUT||hard.outputs.length!==1||!eq(hard.outputs[0].token,c.tokenOut)||hard.outputs[0].minAmount<6_000_000n||hard.outputs[0].minAmount>100_000_000n||!hard.fees.length||hard.fees.some(f=>f!==500&&f!==3000))throw new ApiError('HARD_CONSTRAINT','Registration outside supported treasury recipient, asset and economic envelope.');
   const b=await rpc(()=>c.pc.getBlock());if(hard.deadline<=b.timestamp||hard.deadline>b.timestamp+10800n)throw new ApiError('HARD_CONSTRAINT','Registration deadline is expired or exceeds three hours.');
   req=callRequest('registerIntent','Register bounded intent',c.executor,c.executorAbi,'registerIntent',[hard],[]);
  }else if(decoded.functionName==='settle'||decoded.functionName==='cancelIntent'){
   const route=decoded.functionName==='settle'?'settle':'cancel';
   if(typeof input.operationId!=='string')throw new ApiError('INVALID_SCHEMA','Prepared operation required.');
   const op=getDb().prepare('SELECT route,status,response_json,session_id FROM operations WHERE operation_id=?').get(input.operationId) as {route:string;status:string;response_json:string;session_id:string}|undefined;
   if(!op||op.route!==route||op.status!=='PREPARED'||op.session_id!==sessionId)throw new ApiError('AUTHORITY_MISMATCH','Current session must own the prepared operation.');
   const saved=JSON.parse(op.response_json) as {account:string;target:string;calldata:string};if(!eq(saved.account,account)||!eq(saved.target,c.executor)||!eq(saved.calldata,inner))throw new ApiError('PLAN_MISMATCH','Signed operation differs from the prepared exact call.');
   req=callRequest(route==='settle'?'settle':'cancel',route,c.executor,c.executorAbi,decoded.functionName,decoded.args as readonly unknown[],[]);
  }else throw new ApiError('HARD_CONSTRAINT','Relay refuses all other executor methods.');
 }else throw new ApiError('HARD_CONSTRAINT','Relay target is outside the payment whitelist.');
 const cfg:SetupConfig={...scope,chain:sepolia,tokenIn:c.tokenIn,tokenOut:c.tokenOut,uniswapFactory:c.uniswap.factory,uniswapRouter:c.uniswap.router,guardDefinitions:zeroAddress,rbacDefinitions:zeroAddress};
 const exact=encodeDirectGovernedSubmission(cfg,req,meta);if(!eq(exact,raw))throw new ApiError('PLAN_MISMATCH','Noncanonical signed calldata.');
 const hash=keccak256(exact),latest=getDb().prepare('SELECT state,tx_hash FROM relay_attempts WHERE request_hash=?').get(hash);
 if(latest)throw new ApiError('IDEMPOTENCY_CONFLICT','This signature already has a relay attempt. Inspect its status and receipt; never replay.',false,latest);
 const prepared=await prepareDirectGovernedSubmission(c.pc,cfg,req,meta);
 const max=await rpc(()=>c.pc.getGasPrice()),budget=await feeBudget();
 if(!max||max>MAX_META_GAS_PRICE||prepared.gas*max>budget.perTx)throw new ApiError('OUT_OF_BOUNDS','Current testnet fee exceeds the fixed relay budget. No transaction sent.');
 const worst=prepared.gas*max;
 if(await rpc(()=>c.pc.getBalance({address:signer.address}))<worst)throw new ApiError('OUT_OF_BOUNDS','Dedicated relay test wallet needs test ETH; no transaction sent.');
 const url=process.env.SEPOLIA_RPC_URL;if(!url)throw unavailable();
 const wallet=createWalletClient({chain:sepolia,transport:http(url,{timeout:30000,retryCount:0}),account:signer});
 if(await wallet.getChainId()!==11155111)throw unavailable();
 tx(()=>{const d=getDb(),pending=d.prepare("SELECT request_hash FROM relay_attempts WHERE signer=? AND state IN ('RESERVED','SUBMITTED','UNKNOWN')").get(signer.address.toLowerCase());if(pending)throw new ApiError('IDEMPOTENCY_CONFLICT','Resolve the prior relay attempt before another submission.');
 const rows=d.prepare('SELECT max_fee_wei FROM relay_attempts WHERE signer=? AND created_at>=?').all(signer.address.toLowerCase(),new Date(Date.now()-86400000).toISOString()) as {max_fee_wei:string}[];
 if(rows.reduce((a,x)=>a+BigInt(x.max_fee_wei),0n)+worst>budget.daily)throw new ApiError('OUT_OF_BOUNDS','Daily testnet relay fee budget exhausted.');
 d.prepare("INSERT INTO relay_attempts VALUES(?,?,?,?,'RESERVED',?,NULL,?,?)").run(hash,account.toLowerCase(),actor.toLowerCase(),signer.address.toLowerCase(),worst.toString(),now(),now());});
 let txHash:Hex;try{txHash=await wallet.sendTransaction({chain:sepolia,account:signer,to:prepared.to,data:prepared.data,value:0n,gas:prepared.gas,gasPrice:max});}catch{getDb().prepare("UPDATE relay_attempts SET state='UNKNOWN',updated_at=? WHERE request_hash=?").run(now(),hash);throw new ApiError('RPC_UNAVAILABLE','Broadcast response uncertain. Inspect signer nonce and relay record; do not repeat.');}
 getDb().prepare("UPDATE relay_attempts SET state='SUBMITTED',tx_hash=?,updated_at=? WHERE request_hash=?").run(txHash,now(),hash);
 try{await confirmGoverned(c.pc,cfg,txHash,[c.registryAbi,c.executorAbi]);getDb().prepare("UPDATE relay_attempts SET state='CONFIRMED',updated_at=? WHERE request_hash=?").run(now(),hash);return {txHash,state:'CONFIRMED'};}
 catch{const receipt=await c.pc.getTransactionReceipt({hash:txHash}).catch(()=>null);const state=receipt?'FAILED':'SUBMITTED';getDb().prepare('UPDATE relay_attempts SET state=?,updated_at=? WHERE request_hash=?').run(state,now(),hash);return {txHash,state,note:'Outer/inner verification did not pass; inspect canonical receipt and state before preparing any replacement.'};}
}
