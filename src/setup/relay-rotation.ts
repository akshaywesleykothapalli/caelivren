/** One-time Bloxchain broadcaster replacement, retaining owner and all policy authority roles. */
import {ABIS,SecureOwnable,MetaTransactionSigner,TxAction,metaTxDeadlineFor,type MetaTransaction} from '@bloxchain/sdk';
import {encodeFunctionData,encodeAbiParameters,toFunctionSelector,keccak256,stringToHex,zeroAddress,type Abi,type Address,type PublicClient,type WalletClient,type Chain} from 'viem';
import {OUTER_GAS_LIMIT,MAX_META_GAS_PRICE,META_TTL_SECONDS} from './governed';
import {isProtectedWallet} from '../wallet/testnet';
export type RelayRotation={chain:Chain;account:Address;owner:Address;currentBroadcaster:Address;nextBroadcaster:Address;recovery:Address;signers:readonly Address[]};
const abi=(ABIS as unknown as Record<string,Abi>).SecureOwnable;
const selector=(name:string)=>{const f=abi.find(a=>a.type==='function'&&a.name===name);if(!f||f.type!=='function')throw Error('Missing SecureOwnable ABI');return toFunctionSelector(f);};
const expectedOperation=keccak256(stringToHex('BROADCASTER_UPDATE'));
const executionSelector=selector('executeBroadcasterUpdate'),handlerSelector=selector('updateBroadcasterApprovalWithMetaTx');
const eq=(a:string,b:string)=>a.toLowerCase()===b.toLowerCase();
export function validateRelayRotation(cfg:RelayRotation){
 if(cfg.chain.id!==11155111||cfg.nextBroadcaster===zeroAddress||isProtectedWallet(cfg.nextBroadcaster)||[cfg.owner,cfg.currentBroadcaster,cfg.recovery,...cfg.signers].some(a=>eq(a,cfg.nextBroadcaster)))throw Error('Replacement must be a distinct dedicated Sepolia test broadcaster.');
}
export async function checkRelayRotation(pc:PublicClient,cfg:RelayRotation){
 validateRelayRotation(cfg);if(await pc.getChainId()!==cfg.chain.id)throw Error('Wrong chain.');
 const g=new SecureOwnable(pc,undefined,cfg.account,cfg.chain,cfg.owner),[owner,broadcasters,recovery]=await Promise.all([g.owner(),g.getBroadcasters(),g.getRecovery()]);
 if(!eq(owner,cfg.owner)||!eq(recovery,cfg.recovery)||broadcasters.length!==1||!eq(broadcasters[0],cfg.currentBroadcaster))throw Error('Treasury roles changed. Refresh current configuration.');
 const expected=encodeAbiParameters([{type:'address'},{type:'address'}],[cfg.nextBroadcaster,cfg.currentBroadcaster]);
 const pending=await g.getPendingTransactions(cfg.owner);
 const records=await Promise.all(pending.map(id=>g.getTransaction(id,cfg.owner)));
 const matching=records.filter(r=>eq(r.params.operationType,expectedOperation));
 if(matching.length>1||matching.some(r=>!eq(r.params.target,cfg.account)||!eq(r.params.requester,cfg.owner)||!eq(r.params.executionSelector,executionSelector)||!eq(r.params.executionParams,expected)||r.params.value!==0n))throw Error('A different broadcaster update is pending. Do not create or approve another.');
 return {guard:g,pendingId:matching[0]?.txId??null,expected};
}
export async function prepareRelayRotationRequest(pc:PublicClient,cfg:RelayRotation){
 const s=await checkRelayRotation(pc,cfg);if(s.pendingId!==null)throw Error('Matching rotation is already pending. Do not request again.');
 const data=encodeFunctionData({abi,functionName:'updateBroadcasterRequest',args:[cfg.nextBroadcaster,cfg.currentBroadcaster]});
 const gas=await pc.estimateGas({account:cfg.owner,to:cfg.account,data,value:0n});await pc.call({account:cfg.owner,to:cfg.account,data,value:0n,gas});
 return {to:cfg.account,from:cfg.owner,data,value:0n,gas};
}
export async function signRelayRotation(pc:PublicClient,wallet:WalletClient,cfg:RelayRotation){
 const s=await checkRelayRotation(pc,cfg);if(s.pendingId===null)throw Error('No matching pending rotation.');
 if(!wallet.account||!eq(wallet.account.address,cfg.owner))throw Error('Owner wallet required.');
 const guard=new SecureOwnable(pc,wallet,cfg.account,cfg.chain,cfg.owner);
 const params=await guard.createMetaTxParams(cfg.account,handlerSelector,TxAction.SIGN_META_APPROVE,await metaTxDeadlineFor(pc,META_TTL_SECONDS),MAX_META_GAS_PRICE,cfg.owner);
 const unsigned=await guard.generateUnsignedMetaTransactionForExisting(s.pendingId,params);
 const signed=await new MetaTransactionSigner(pc,wallet,cfg.account,cfg.chain).signMetaTransactionWithWallet(unsigned);
 assertRotationSignature(cfg,signed,s.pendingId,s.expected);return signed;
}
export function assertRotationSignature(cfg:RelayRotation,signed:MetaTransaction,pendingId:bigint,expected:string){
 const p=signed.txRecord.params,m=signed.params;
 if(signed.txRecord.txId!==pendingId||!eq(p.target,cfg.account)||!eq(p.requester,cfg.owner)||p.value!==0n||!eq(p.operationType,expectedOperation)||!eq(p.executionSelector,executionSelector)||!eq(p.executionParams,expected)||!eq(m.signer,cfg.owner)||!eq(m.handlerContract,cfg.account)||!eq(m.handlerSelector,handlerSelector)||BigInt(m.chainId)!==11155111n)throw Error('Signature does not match the pending broadcaster replacement.');
}
export async function prepareRelayRotationApproval(pc:PublicClient,cfg:RelayRotation,signed:MetaTransaction){
 const s=await checkRelayRotation(pc,cfg);if(s.pendingId===null)throw Error('Matching pending rotation no longer exists.');
 assertRotationSignature(cfg,signed,s.pendingId,s.expected);
 const data=encodeFunctionData({abi,functionName:'updateBroadcasterApprovalWithMetaTx',args:[signed]});
 await pc.call({account:cfg.currentBroadcaster,to:cfg.account,data,value:0n,gas:OUTER_GAS_LIMIT});
 return {from:cfg.currentBroadcaster,to:cfg.account,data,value:0n,gas:OUTER_GAS_LIMIT};
}
