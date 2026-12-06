/**
 * Governed-account permission setup (P1 step 6), shared by the browser panel and the local fork rehearsal.
 * Mirrors the sequence tested in scripts/fork-settlement.ts. Holds no keys: every signature and transaction
 * goes through the supplied WalletClient (MetaMask in the browser, unlocked Anvil accounts on a local fork).
 */
import {decodeErrorResult,encodeFunctionData,toFunctionSelector,toFunctionSignature,parseAbi,keccak256,stringToHex,type Abi,type Address,type Chain,type Hex,type PublicClient,type WalletClient} from 'viem';
import {GuardController,RuntimeRBAC,MetaTransactionSigner,metaTxDeadlineFor,guardConfigBatchExecutionParams,encodeRegisterFunction,encodeAddTargetToWhitelist,roleConfigBatchExecutionParams,encodeAddFunctionToRole,encodeRemoveFunctionFromRole,GuardConfigActionType,RoleConfigActionType,GUARD_CONTROLLER_FUNCTION_SELECTORS as GS,GUARD_CONTROLLER_OPERATION_TYPES as GO,RUNTIME_RBAC_FUNCTION_SELECTORS as RS,RUNTIME_RBAC_OPERATION_TYPES as RO,TxAction,assertInnerSuccess,ALL_ERROR_ABI,ABIS,type MetaTransaction} from '@bloxchain/sdk';

export type Artifact={abi:Abi;bytecode:Hex};
export type SetupConfig={chain:Chain;account:Address;owner:Address;broadcaster:Address;guardDefinitions:Address;rbacDefinitions:Address;uniswapFactory:Address;uniswapRouter:Address;tokenIn:Address;tokenOut:Address;signers:readonly [Address,Address,Address]};
export type Contracts={registry:Address;executor:Address};
/** One owner-signed, broadcaster-submitted governed operation. */
export type MetaRequest={id:'guard'|'role'|'revoke'|'enroll'|'registerIntent'|'approve'|'settle'|'cancelGuard'|'cancelRole'|'cancel';label:string;kind:'guard'|'role'|'call';target:Address;executionSelector:Hex;executionParams:Hex;operation:Hex;handlerSelector:Hex;summary:string[]};

const labelHash=(s:string):Hex=>keccak256(stringToHex(s));
// SDK 2.0.2 ROLES exports double-encode the label; derive canonical bytes32 hashes (as in fork-settlement.ts).
export const ROLES={OWNER_ROLE:labelHash('OWNER_ROLE'),BROADCASTER_ROLE:labelHash('BROADCASTER_ROLE')} as const;
export const CF_ACTION=labelHash('CF_ACTION');
/** Inner execution gas cap. Sepolia (Amsterdam pricing) used ~4.8x fork gas for creation; fork used 8M here. */
export const INNER_GAS_LIMIT=40_000_000n;
/** Signed meta-transactions stay valid this long, leaving time to switch wallet accounts. */
export const META_TTL_SECONDS=1800n;
/** Outer gas for governed submissions. Bloxchain catches inner failures, so wallet gas estimation only needs the outer
 *  call to succeed and can under-provision the inner call (observed: 19.1M outer, inner out of gas, tx 0x379c0810…).
 *  Must exceed INNER_GAS_LIMIT * 64/63 plus outer overhead; below Sepolia's 100M per-transaction cap. */
export const OUTER_GAS_LIMIT=70_000_000n;
export const MAX_META_GAS_PRICE=100_000_000_000n; // 100 gwei ceiling inside the signed meta-tx
/** Demo policy values, identical to the passing fork run. */
export const ENROLL_POLICY={maxInput:100_000_000_000_000n,fees:[3000]} as const;

const erc20=parseAbi(['function approve(address spender,uint256 amount) returns(bool)']);
const registryView=parseAbi(['function enrolled(address) view returns(bool)']);
const executorView=parseAbi(['function registry() view returns(address)','function factory() view returns(address)','function router() view returns(address)']);

export function functionDefs(cfg:SetupConfig,c:Contracts,abis:{registry:Abi;executor:Abi}){
 const pick=(abi:Abi,name:string,address:Address,label:string)=>{const fn=abi.find(a=>a.type==='function'&&a.name===name);if(!fn||fn.type!=='function')throw new Error(`ABI lacks ${name}`);return {label,address,signature:toFunctionSignature(fn),selector:toFunctionSelector(fn)};};
 return [pick(abis.registry,'enroll',c.registry,'PolicyRegistry.enroll'),pick(abis.executor,'registerIntent',c.executor,'ConsentExecutor.registerIntent'),pick(erc20,'approve',cfg.tokenIn,'WETH.approve'),pick(abis.executor,'settle',c.executor,'ConsentExecutor.settle')];
}

/** FR-14: ConsentExecutor.cancelIntent, enabled separately from the P1 set (guard registration + role grants). */
export function cancelDefs(c:Contracts,executorAbi:Abi):ReturnType<typeof functionDefs>{
 const fn=executorAbi.find(a=>a.type==='function'&&a.name==='cancelIntent');if(!fn||fn.type!=='function')throw new Error('ABI lacks cancelIntent');
 return [{label:'ConsentExecutor.cancelIntent',address:c.executor,signature:toFunctionSignature(fn),selector:toFunctionSelector(fn)}];
}

export function guardRequest(pc:PublicClient,cfg:SetupConfig,defs:ReturnType<typeof functionDefs>,id:'guard'|'cancelGuard'='guard'):MetaRequest{
 const actions=defs.flatMap(d=>[{actionType:GuardConfigActionType.REGISTER_FUNCTION,data:encodeRegisterFunction(pc,cfg.guardDefinitions,d.signature,'CF_ACTION',[TxAction.SIGN_META_REQUEST_AND_APPROVE,TxAction.EXECUTE_META_REQUEST_AND_APPROVE])},{actionType:GuardConfigActionType.ADD_TARGET_TO_WHITELIST,data:encodeAddTargetToWhitelist(pc,cfg.guardDefinitions,d.selector,d.address)}]);
 return {id,label:`Register ${defs.length} function${defs.length===1?'':'s'} and whitelist ${defs.length===1?'its target':'their targets'}`,kind:'guard',target:cfg.account,executionSelector:GS.GUARD_CONFIG_BATCH_EXECUTE_SELECTOR as Hex,executionParams:guardConfigBatchExecutionParams(pc,cfg.guardDefinitions,actions) as Hex,operation:GO.CONTROLLER_CONFIG_BATCH as Hex,handlerSelector:GS.GUARD_CONFIG_BATCH_META_SELECTOR as Hex,summary:defs.map(d=>`${d.label} ${d.selector} → only target ${d.address}`)};
}

export function roleRequest(pc:PublicClient,cfg:SetupConfig,defs:ReturnType<typeof functionDefs>,id:'role'|'cancelRole'='role'):MetaRequest{
 const actions=defs.flatMap(d=>[{actionType:RoleConfigActionType.ADD_FUNCTION_TO_ROLE,data:encodeAddFunctionToRole(pc,cfg.rbacDefinitions,ROLES.OWNER_ROLE,{functionSelector:d.selector,grantedActionsBitmap:1<<TxAction.SIGN_META_REQUEST_AND_APPROVE})},{actionType:RoleConfigActionType.ADD_FUNCTION_TO_ROLE,data:encodeAddFunctionToRole(pc,cfg.rbacDefinitions,ROLES.BROADCASTER_ROLE,{functionSelector:d.selector,grantedActionsBitmap:1<<TxAction.EXECUTE_META_REQUEST_AND_APPROVE})}]);
 return {id,label:`Owner may sign, broadcaster may execute — ${defs.length===1?defs[0].label+' only':`these ${defs.length} functions only`}`,kind:'role',target:cfg.account,executionSelector:RS.ROLE_CONFIG_BATCH_EXECUTE_SELECTOR as Hex,executionParams:roleConfigBatchExecutionParams(pc,cfg.rbacDefinitions,actions) as Hex,operation:RO.ROLE_CONFIG_BATCH as Hex,handlerSelector:RS.ROLE_CONFIG_BATCH_META_SELECTOR as Hex,summary:defs.map(d=>`${d.label}: OWNER sign-only, BROADCASTER execute-only`)};
}

/** Revocation: remove the given functions from OWNER_ROLE (sign) and BROADCASTER_ROLE (execute) in one role batch.
 *  Function registration and target whitelist are left in place: without a role grant nobody can sign or execute them. */
export function revokeRequest(pc:PublicClient,cfg:SetupConfig,defs:ReturnType<typeof functionDefs>):MetaRequest{
 if(!defs.length)throw new Error('Nothing to revoke.');
 const actions=defs.flatMap(d=>[ROLES.OWNER_ROLE,ROLES.BROADCASTER_ROLE].map(role=>({actionType:RoleConfigActionType.REMOVE_FUNCTION_FROM_ROLE,data:encodeRemoveFunctionFromRole(pc,cfg.rbacDefinitions,role,d.selector as Hex)})));
 return {id:'revoke',label:`Revoke ${defs.map(d=>d.label).join(', ')} from owner and broadcaster`,kind:'role',target:cfg.account,executionSelector:RS.ROLE_CONFIG_BATCH_EXECUTE_SELECTOR as Hex,executionParams:roleConfigBatchExecutionParams(pc,cfg.rbacDefinitions,actions) as Hex,operation:RO.ROLE_CONFIG_BATCH as Hex,handlerSelector:RS.ROLE_CONFIG_BATCH_META_SELECTOR as Hex,summary:defs.map(d=>`${d.label} ${d.selector}: remove OWNER sign and BROADCASTER execute`)};
}

export function enrollArgs(cfg:SetupConfig,maxInput:bigint=ENROLL_POLICY.maxInput){
 return [cfg.signers,maxInput,[{token:cfg.tokenOut,accepted:true,invoiceMinimum:1n}],[...ENROLL_POLICY.fees]] as const;
}
export function enrollRequest(cfg:SetupConfig,c:Contracts,registryAbi:Abi,maxInput?:bigint):MetaRequest{
 const data=encodeFunctionData({abi:registryAbi,functionName:'enroll',args:enrollArgs(cfg,maxInput) as unknown as unknown[]});
 return {id:'enroll',label:'Allowed operation: enroll the account in PolicyRegistry',kind:'call',target:c.registry,executionSelector:data.slice(0,10) as Hex,executionParams:`0x${data.slice(10)}`,operation:CF_ACTION,handlerSelector:GS.REQUEST_AND_APPROVE_EXECUTION_SELECTOR as Hex,summary:[`Treasury ${cfg.signers[0]}`,`Supplier ${cfg.signers[1]}`,`Security ${cfg.signers[2]}`,`maxInput ${maxInput??ENROLL_POLICY.maxInput} wei WETH`,`accepted output ${cfg.tokenOut} (min 1)`,`allowed pool fee ${ENROLL_POLICY.fees.join(',')}`]};
}

/** Owner signs (eth_signTypedData_v4). The SDK recovers the signer from the contract-computed digest and throws on mismatch. */
/** Generic governed call (owner signs, broadcaster submits) to a whitelisted target/selector. */
export function callRequest(id:'registerIntent'|'approve'|'settle'|'cancel',label:string,target:Address,abi:Abi,functionName:string,args:readonly unknown[],summary:string[]):MetaRequest{
 const data=encodeFunctionData({abi,functionName,args:args as unknown[]});
 return {id,label,kind:'call',target,executionSelector:data.slice(0,10) as Hex,executionParams:`0x${data.slice(10)}`,operation:CF_ACTION,handlerSelector:GS.REQUEST_AND_APPROVE_EXECUTION_SELECTOR as Hex,summary};
}
export async function signRequest(pc:PublicClient,ownerWallet:WalletClient,cfg:SetupConfig,req:MetaRequest):Promise<MetaTransaction>{
 const signer=ownerWallet.account?.address;if(!signer||signer.toLowerCase()!==cfg.owner.toLowerCase())throw new Error('Connect the owner (Caelivren Test) to sign.');
 const guard=new GuardController(pc,ownerWallet,cfg.account,cfg.chain);
 const meta=await guard.createMetaTxParams(cfg.account,req.handlerSelector,TxAction.SIGN_META_REQUEST_AND_APPROVE,await metaTxDeadlineFor(pc,META_TTL_SECONDS),MAX_META_GAS_PRICE,cfg.owner);
 const unsigned=await guard.generateUnsignedMetaTransactionForNew(cfg.broadcaster,req.target,0n,INNER_GAS_LIMIT,req.operation,req.executionSelector,req.executionParams,meta);
 const signed=await new MetaTransactionSigner(pc,ownerWallet,cfg.account,cfg.chain).signMetaTransactionWithWallet(unsigned);
 assertSignedMatches(signed,cfg,req);return signed;
}
/** Re-checks the signed payload binds exactly the reviewed request before anything is submitted. */
export function assertSignedMatches(signed:MetaTransaction,cfg:SetupConfig,req:MetaRequest){
 const p=signed.txRecord.params;
 const ok=p.requester.toLowerCase()===cfg.broadcaster.toLowerCase()&&p.target.toLowerCase()===req.target.toLowerCase()&&p.value===0n&&p.operationType.toLowerCase()===req.operation.toLowerCase()&&p.executionSelector.toLowerCase()===req.executionSelector.toLowerCase()&&p.executionParams.toLowerCase()===req.executionParams.toLowerCase()&&signed.params.signer.toLowerCase()===cfg.owner.toLowerCase()&&BigInt(signed.params.chainId)===BigInt(cfg.chain.id);
 if(!ok)throw new Error('Signed meta-transaction differs from the reviewed request. Nothing submitted.');
}
/** Copy of a signed enroll meta-tx with altered parameters and the original signature: must be rejected on-chain. */
export function mutateEnroll(signed:MetaTransaction,cfg:SetupConfig,c:Contracts,registryAbi:Abi):MetaTransaction{
 const changed=enrollRequest(cfg,c,registryAbi,ENROLL_POLICY.maxInput*10n);
 return {...signed,txRecord:{...signed.txRecord,params:{...signed.txRecord.params,executionParams:changed.executionParams}}};
}

/** Submits a signed meta-tx from `wallet`. expectRevert skips pre-flight simulation so a rejection is recorded on-chain. */
export async function submitSigned(pc:PublicClient,wallet:WalletClient,cfg:SetupConfig,req:MetaRequest,signed:MetaTransaction,opts:{expectRevert?:boolean;gas?:bigint}={}):Promise<Hex>{
 const from=wallet.account?.address;if(!from)throw new Error('Connect a wallet account to submit.');
 const options={from,gas:opts.gas??OUTER_GAS_LIMIT,simulationMode:opts.expectRevert?'skip' as const:'strict' as const};
 if(req.kind==='role')return (await new RuntimeRBAC(pc,wallet,cfg.account,cfg.chain).roleConfigBatchRequestAndApprove(signed,options)).hash as Hex;
 const guard=new GuardController(pc,wallet,cfg.account,cfg.chain);
 return (await (req.kind==='guard'?guard.guardConfigBatchRequestAndApprove(signed,options):guard.requestAndApproveExecution(signed,options))).hash as Hex;
}

/**
 * Prepare the exact direct transaction before handing it to the wallet.
 * Both the signed outer request and the independent inner call are simulated. An outer eth_call
 * alone cannot prove inner execution, so the mined receipt still needs assertInnerSuccess.
 */
export function encodeDirectGovernedSubmission(cfg:SetupConfig,req:MetaRequest,signed:MetaTransaction){
 assertSignedMatches(signed,cfg,req);
 const abi=(ABIS as unknown as Record<string,Abi>)[req.kind==='role'?'RuntimeRBAC':'GuardController'];
 const functionName=req.kind==='role'?'roleConfigBatchRequestAndApprove':req.kind==='guard'?'guardConfigBatchRequestAndApprove':'requestAndApproveExecution';
 const data=encodeFunctionData({abi,functionName,args:[signed as never]});
 if(data.slice(0,10).toLowerCase()!==req.handlerSelector.toLowerCase())throw Error('Unexpected direct handler.');
 return data;
}
export async function prepareDirectGovernedSubmission(pc:PublicClient,cfg:SetupConfig,req:MetaRequest,signed:MetaTransaction){
 const data=encodeDirectGovernedSubmission(cfg,req,signed);
 const signedInnerGas=signed.txRecord.params.gasLimit;
 if(signedInnerGas!==INNER_GAS_LIMIT)throw Error('Signed inner gas cap changed.');
 const block=await pc.getBlock();
 const innerData=(req.executionSelector+req.executionParams.slice(2)) as Hex;
 const innerEstimate=await pc.estimateGas({account:cfg.account,to:req.target,data:innerData,blockNumber:block.number});
 if(innerEstimate>signedInnerGas)throw Error('Independent inner estimate exceeds signed cap.');
 await pc.call({account:cfg.account,to:req.target,data:innerData,gas:signedInnerGas,blockNumber:block.number});
 await pc.call({account:cfg.broadcaster,to:cfg.account,data,value:0n,gas:OUTER_GAS_LIMIT,blockNumber:block.number});
 if((await pc.getBlock({blockNumber:block.number})).hash!==block.hash)throw Error('Simulation block changed; prepare again.');
 return {from:cfg.broadcaster,to:cfg.account,data,value:0n,gas:OUTER_GAS_LIMIT,innerEstimate,block:block.number};
}

/** Replay test (6d): resend the exact calldata of an already-mined governed submission. The meta-transaction inside is consumed, so the account must refuse it. */
export async function replayExact(pc:PublicClient,wallet:WalletClient,cfg:SetupConfig,minedHash:Hex,gas:bigint):Promise<Hex>{
 const from=wallet.account?.address;if(!from)throw new Error('Connect a wallet account to submit.');
 const t=await pc.getTransaction({hash:minedHash});
 if(t.to?.toLowerCase()!==cfg.account.toLowerCase()||t.from.toLowerCase()!==cfg.broadcaster.toLowerCase())throw new Error(`${minedHash} is not a broadcaster submission to ${cfg.account}; refusing to replay it.`);
 return wallet.sendTransaction({account:from,chain:cfg.chain,to:cfg.account,data:t.input,value:0n,gas});
}

export async function deploy(pc:PublicClient,ownerWallet:WalletClient,cfg:SetupConfig,artifact:Artifact,args:unknown[]):Promise<{hash:Hex;address:Address}>{
 const account=ownerWallet.account;if(!account||account.address.toLowerCase()!==cfg.owner.toLowerCase())throw new Error('Connect the owner (Caelivren Test) to deploy.');
 const hash=await ownerWallet.deployContract({chain:cfg.chain,account,abi:artifact.abi,bytecode:artifact.bytecode,args});
 const receipt=await pc.waitForTransactionReceipt({hash,timeout:300_000});if(receipt.status!=='success'||!receipt.contractAddress)throw new Error(`Deployment ${hash} did not succeed.`);
 return {hash,address:receipt.contractAddress};
}

/** Authoritative on-chain status of every setup step. Whitelist reads are role-gated, so they are read as the owner (eth_call only). */
export async function readSetupState(pc:PublicClient,cfg:SetupConfig,c:Partial<Contracts>,abis?:{registry:Abi;executor:Abi}){
 const code=async(a?:Address)=>!!a&&!!(await pc.getCode({address:a}))?.replace(/^0x$/,'');
 const state:Record<string,unknown>={registryDeployed:await code(c.registry),executorDeployed:await code(c.executor)};
 if(state.executorDeployed&&c.executor){const r=(fn:'registry'|'factory'|'router')=>pc.readContract({address:c.executor!,abi:executorView,functionName:fn});const [reg,fac,rou]=await Promise.all([r('registry'),r('factory'),r('router')]);state.executorWiring={registry:reg,factory:fac,router:rou,ok:reg.toLowerCase()===c.registry?.toLowerCase()&&fac.toLowerCase()===cfg.uniswapFactory.toLowerCase()&&rou.toLowerCase()===cfg.uniswapRouter.toLowerCase()};}
 if(state.registryDeployed&&state.executorDeployed&&abis){const guard=new GuardController(pc,undefined,cfg.account,cfg.chain);const defs=functionDefs(cfg,c as Contracts,abis);const wl=await Promise.all(defs.map(async d=>{try{const t=await guard.getFunctionWhitelistTargets(d.selector as Hex,cfg.owner);return {label:d.label,targets:t,ok:t.length===1&&t[0].toLowerCase()===d.address.toLowerCase()};}catch{return {label:d.label,targets:[],ok:false};}}));state.whitelist=wl;state.guardConfigured=wl.every(w=>w.ok);
  state.enrolled=await pc.readContract({address:c.registry!,abi:registryView,functionName:'enrolled',args:[cfg.account]});}
 return state;
}
/** Outer receipt success is not enough: Bloxchain records inner execution status in events. */
export async function confirmGoverned(pc:PublicClient,cfg:SetupConfig,hash:Hex,abis:Abi[]){
 const receipt=await pc.waitForTransactionReceipt({hash,timeout:300_000});
 if(receipt.status!=='success')throw new Error(`Transaction ${hash} reverted.`);
 assertInnerSuccess(receipt,{address:cfg.account,abi:abis.flat()});return receipt;
}
/** For intended rejections: returns the receipt status without throwing. */
export async function receiptStatus(pc:PublicClient,hash:Hex){const r=await pc.waitForTransactionReceipt({hash,timeout:300_000});return {status:r.status,blockNumber:r.blockNumber,gasUsed:r.gasUsed};}

/** Read-only: eth_call of a governed execution submission from `from`. Returns 'OK' or the decoded custom error
 *  (e.g. NoPermission). Never sends a transaction. Used to prove refusals without mining failures. */
export async function simulateGovernedCall(pc:PublicClient,cfg:SetupConfig,signed:MetaTransaction,from:Address):Promise<string>{
 const abi=(ABIS as unknown as Record<string,Abi>).GuardController;
 const data=encodeFunctionData({abi,functionName:'requestAndApproveExecution',args:[signed as never]});
 try{await pc.call({account:from,to:cfg.account,data,gas:OUTER_GAS_LIMIT});return 'OK';}
 catch(e){let d:unknown=e;while(d&&typeof d==='object'&&!(typeof (d as {data?:unknown}).data==='string')&&'cause' in d)d=(d as {cause:unknown}).cause;
  const raw=(d as {data?:Hex})?.data;if(raw&&raw.length>=10){try{const r=decodeErrorResult({abi:ALL_ERROR_ABI,data:raw});return r.errorName;}catch{return `revert ${raw.slice(0,10)}`;}}
  return `error: ${String((e as Error).message).slice(0,120)}`;}
}
