/** F4 read-only state check for cancellation and nonce burning on Sepolia. Sends nothing. It reports:
 *  - whether ConsentExecutor.cancelIntent is granted to OWNER (sign) and BROADCASTER (execute);
 *  - ETH balance, nonce, pending nonce and code of the owner, broadcaster and Treasury signer;
 *  - optionally, an intent's status and direct-EOA refusal simulations.
 *  Usage: npx tsx scripts/check-cancel-state.ts <label> [intentId] [policyId:nonce] → evidence/F4-cancel-state.json (keyed by label) */
import {readFile,writeFile} from 'node:fs/promises';
import {BaseError,ContractFunctionRevertedError,formatEther,toFunctionSelector,toFunctionSignature,type Abi,type Address,type Hex} from 'viem';
import {GuardController} from '@bloxchain/sdk';
import {sepoliaClient} from '../src/adapters/bloxchain';
import {PUBLIC_SETUP as S} from '../src/setup/public-config';
import {ROLES} from '../src/setup/governed';
import {sepolia} from 'viem/chains';
const [label='current',intentId,burn]=process.argv.slice(2);
const c=sepoliaClient();const ev=JSON.parse(await readFile('evidence/governed-setup.json','utf8'));const executor=ev.steps.executor.address as Address;
const exAbi=JSON.parse(await readFile('out/ConsentExecutor.sol/ConsentExecutor.json','utf8')).abi as Abi;
const fn=exAbi.find(a=>a.type==='function'&&a.name==='cancelIntent');if(!fn||fn.type!=='function')throw new Error('no cancelIntent');const sel=toFunctionSelector(toFunctionSignature(fn)).toLowerCase();
const block=await c.getBlockNumber();
const g=new GuardController(c as never,undefined,S.account as Address,sepolia);
const perm=async(role:Hex)=>((await g.getActiveRolePermissions(role,S.owner as Address)) as {functionSelector:string;grantedActionsBitmap:number|bigint}[]).find(x=>x.functionSelector.toLowerCase()===sel);
const [po,pb]=await Promise.all([perm(ROLES.OWNER_ROLE),perm(ROLES.BROADCASTER_ROLE)]);
const who={owner:S.owner,broadcaster:S.broadcaster,treasury:S.signers[0]} as Record<string,Address>;
const wallets:Record<string,unknown>={};
for(const [k,a] of Object.entries(who)){const [bal,n,np,code]=await Promise.all([c.getBalance({address:a,blockNumber:block}),c.getTransactionCount({address:a,blockTag:'latest'}),c.getTransactionCount({address:a,blockTag:'pending'}),c.getCode({address:a,blockNumber:block})]);
 wallets[k]={address:a,eth:formatEther(bal),nonce:n,pendingNonce:np,pending:np>n,code:code&&code!=='0x'?(code.startsWith('0xef0100')?`EIP-7702 delegation to 0x${code.slice(8)}`:`contract code (${(code.length-2)/2} bytes)`):'none'};}
const sim=async(from:Address,functionName:string,args:unknown[])=>{try{await c.simulateContract({address:executor,abi:exAbi,functionName,args,account:from,blockNumber:block} as never);return 'OK';}catch(e){if(e instanceof BaseError){const r=e.walk(x=>x instanceof ContractFunctionRevertedError) as ContractFunctionRevertedError|null;if(r?.data?.errorName)return r.data.errorName;}return 'ERROR '+String((e as Error).message).slice(0,80);}};
let intent:Record<string,unknown>|undefined;
if(intentId){const st=Number(await c.readContract({address:executor,abi:exAbi,functionName:'status',args:[intentId as Hex],blockNumber:block}));
 intent={intentId,status:['NONE','ACTIVE','SETTLED','CANCELLED'][st],directCancelByBroadcaster:await sim(S.broadcaster as Address,'cancelIntent',[intentId]),directCancelByOwner:await sim(S.owner as Address,'cancelIntent',[intentId])};}
let nonce:Record<string,unknown>|undefined;
if(burn){const [pid,n]=burn.split(':');nonce={policyId:pid,nonce:n,usedOnChain:await c.readContract({address:executor,abi:exAbi,functionName:'usedNonce',args:[pid as Hex,S.signers[0] as Address,BigInt(n)],blockNumber:block}),burnByNonAuthority:await sim(S.signers[1] as Address,'burnNonce',[pid,BigInt(n)])};}
const out={chainId:11155111,mode:'read-only Sepolia reads and eth_call; no transaction sent',block:block.toString(),executor,account:S.account,cancelIntent:{selector:sel,ownerSign:!!po,broadcasterExecute:!!pb,ownerBitmap:po?String(po.grantedActionsBitmap):null,broadcasterBitmap:pb?String(pb.grantedActionsBitmap):null},wallets,intent,nonce,checkedAt:new Date().toISOString()};
const file='evidence/F4-cancel-state.json';let all:Record<string,unknown>={};try{all=JSON.parse(await readFile(file,'utf8'));}catch{}
all[label]=out;await writeFile(file,JSON.stringify(all,(_k,v)=>typeof v==='bigint'?v.toString():v,2)+'\n');console.log(JSON.stringify(out,(_k,v)=>typeof v==='bigint'?v.toString():v,1));
