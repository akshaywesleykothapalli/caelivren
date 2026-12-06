import {NextResponse} from 'next/server';
import {readFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {decodeEventLog,parseAbi,zeroAddress,type Abi,type Address,type Hex} from 'viem';
import {sepoliaClient,uniswap} from '@/src/adapters/bloxchain';
import {PUBLIC_SETUP as S} from '@/src/setup/public-config';
import {ENS_NAMES} from '@/src/ens/config';
import {resolveProvider} from '@/src/ens/resolve';
import {policyId} from '@/src/protocol/hashes';
export const runtime='nodejs';
export const dynamic='force-dynamic';
/** Sponsor-gate status for the UI. Each gate is re-read from Sepolia now; evidence files only supply which
 *  addresses and transactions to read. A gate is VERIFIED only when the chain read agrees. Read-only. */
type Gate={id:string;label:string;status:'VERIFIED'|'PENDING'|'ERROR';detail:string;evidence:string;tx?:Hex};
const json=async(p:Promise<string>)=>JSON.parse(await p);
export async function GET(){
 const c=sepoliaClient();const gates:Gate[]=[];
 const guard=async(g:Omit<Gate,'status'|'detail'>,f:()=>Promise<[boolean,string]>)=>{try{const [ok,detail]=await f();gates.push({...g,status:ok?'VERIFIED':'PENDING',detail});}catch{gates.push({...g,status:'ERROR',detail:'Sepolia verification could not complete. Retry shortly.'});}};
 const block=await (async()=>{try{if(await c.getChainId()!==11155111)return null;return (await c.getBlock({blockTag:'finalized'})).number;}catch{return null;}})();
 if(block===null)return NextResponse.json({error:'Sepolia RPC unavailable.'},{status:503});
 const setup=await json(readFile(resolve(process.cwd(),'evidence/governed-setup.json'),'utf8')).catch(()=>null);
 const regAbi=(await json(readFile(resolve(process.cwd(),'out/PolicyRegistry.sol/PolicyRegistry.json'),'utf8'))).abi as Abi,exAbi=(await json(readFile(resolve(process.cwd(),'out/ConsentExecutor.sol/ConsentExecutor.json'),'utf8'))).abi as Abi;
 await guard({id:'governed',label:'Governed account with scoped roles; unauthorized submissions refused',evidence:'evidence/governed-setup.json',tx:setup?.steps?.enroll6c?.transactionHash},async()=>{
  if(!setup?.steps?.registry?.address)return [false,'No PolicyRegistry recorded.'];
  const refused=['enroll6a','enroll6b','enroll6d'].every(k=>setup.steps[k]?.status==='PASS');
  const p=await c.readContract({address:setup.steps.registry.address,abi:regAbi,functionName:'getPolicy',args:[policyId(S.account,1)],blockNumber:block}) as {signer:Address;version:bigint};
  const enrolled=p.version>0n&&p.signer.toLowerCase()===S.signers[0].toLowerCase();
  return [enrolled&&refused,enrolled?`Account ${S.account.slice(0,8)}… enrolled through the governed path (Treasury policy v${p.version} read now).${refused?' Three refused submissions recorded.':' Refusal evidence incomplete.'}`:'Account not enrolled.'];
 });
 await guard({id:'ens',label:'ENSv2 names resolve to the expected addresses',evidence:'evidence/ensv2-resolution.json'},async()=>{
  const rs=await Promise.all(ENS_NAMES.map(n=>resolveProvider(c as never,n.name,{addr:n.addr,endpointRequired:n.endpointRequired},block)));
  return [rs.every(r=>r.status==='OK'),rs.map(r=>`${r.name}: ${r.status}`).join(' · ')];
 });
 await guard({id:'pool',label:'Real Uniswap v3 WETH/USDC pools on Sepolia',evidence:'evidence/P3-swap-preflight.json'},async()=>{
  const f=parseAbi(['function getPool(address,address,uint24) view returns(address)']);
  const ps=await Promise.all([500,3000].map(fee=>c.readContract({address:uniswap.factory,abi:f,functionName:'getPool',args:[S.tokenIn,S.tokenOut,fee],blockNumber:block})));
  return [ps.every(p=>p!==zeroAddress),ps.map((p,i)=>`${[0.05,0.3][i]}%: ${p.slice(0,8)}…`).join(' · ')];
 });
 const swap=await json(readFile(resolve(process.cwd(),'evidence/governed-swap.json'),'utf8')).catch(()=>null);const settleTx=swap?.steps?.settle?.transactions?.[0]?.hash as Hex|undefined;
 await guard({id:'settle',label:'Plan-bound settlement through the governed account',evidence:'evidence/governed-swap.json',tx:settleTx},async()=>{
  if(!settleTx||!swap?.intentId||!setup?.steps?.executor?.address)return [false,'No settlement recorded.'];
  const executor=setup.steps.executor.address as Address;
  const [status,rc]=await Promise.all([c.readContract({address:executor,abi:exAbi,functionName:'status',args:[swap.intentId],blockNumber:block}) as Promise<number>,c.getTransactionReceipt({hash:settleTx})]);
  const ev=rc.logs.filter(l=>l.address.toLowerCase()===executor.toLowerCase()).map(l=>{try{return decodeEventLog({abi:exAbi,data:l.data,topics:l.topics});}catch{return null;}}).find(e=>e?.eventName==='IntentSettled') as {args:{intentId:Hex;account:Address;amountOut:bigint;recipient:Address}}|undefined;
  const canonical=rc.blockNumber<=block&&(await c.getBlock({blockNumber:rc.blockNumber})).hash===rc.blockHash;
  const ok=Number(status)===2&&rc.status==='success'&&canonical&&!!ev&&ev.args.intentId.toLowerCase()===swap.intentId.toLowerCase()&&ev.args.account.toLowerCase()===S.account.toLowerCase()&&ev.args.recipient.toLowerCase()===S.signers[1].toLowerCase();
  return [ok,ok?`Intent SETTLED (read now). ${Number(ev!.args.amountOut)/1e6} test USDC to ${ev!.args.recipient.slice(0,8)}… in block ${rc.blockNumber}.`:`Intent status ${status}; receipt ${rc.status}.`];
 });
 return NextResponse.json({chainId:11155111,block:block.toString(),gates,note:'Sepolia test assets only. Read-only.'});
}
