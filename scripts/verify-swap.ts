// Read-only verification of public P3 swap steps. Merges results into evidence/governed-swap.json.
// Usage: npx tsx scripts/verify-swap.ts fund <depositTx> <transferTx> | intent <tx> | approve <tx> | settle <tx>
import {readFile,writeFile} from 'node:fs/promises';
import {createPublicClient,http,parseAbi,decodeEventLog,formatEther,formatUnits,type Abi,type Hex} from 'viem';
import {sepolia} from 'viem/chains';
import {PUBLIC_SETUP as S} from '../src/setup/public-config';
import {uniswap} from '../src/adapters/bloxchain';
import {confirmGoverned} from '../src/setup/governed';
const [step,...hashes]=process.argv.slice(2) as [string,...Hex[]];
const c=createPublicClient({chain:sepolia,transport:http(process.env.SEPOLIA_RPC_URL||'https://ethereum-sepolia-rpc.publicnode.com')});
const file='evidence/governed-swap.json';const ev:Record<string,any>=JSON.parse(await readFile(file,'utf8').catch(()=>'{"chainId":11155111,"account":"'+S.account+'","steps":{}}'));
const setup=JSON.parse(await readFile('evidence/governed-setup.json','utf8'));const executor=setup.steps.executor.address,registry=setup.steps.registry.address;
const exAbi=JSON.parse(await readFile('out/ConsentExecutor.sol/ConsentExecutor.json','utf8')).abi as Abi,regAbi=JSON.parse(await readFile('out/PolicyRegistry.sol/PolicyRegistry.json','utf8')).abi as Abi;
const weth=parseAbi(['event Transfer(address indexed src,address indexed dst,uint256 wad)','event Deposit(address indexed dst,uint256 wad)','event Approval(address indexed src,address indexed guy,uint256 wad)','function balanceOf(address) view returns(uint256)','function allowance(address,address) view returns(uint256)']);
const checks:{name:string;ok:boolean;detail:unknown}[]=[];const check=(name:string,ok:boolean,detail:unknown)=>checks.push({name,ok,detail});
const j=(v:unknown)=>JSON.parse(JSON.stringify(v,(_k,x)=>typeof x==='bigint'?x.toString():x));
const AMOUNT=150_000_000_000_000n;const txs=[];
for(const h of hashes){const [t,r]=await Promise.all([c.getTransaction({hash:h}),c.getTransactionReceipt({hash:h})]);txs.push({hash:h,block:r.blockNumber.toString(),from:t.from,to:t.to,selector:t.input.slice(0,10),gasLimit:t.gas.toString(),gasUsed:r.gasUsed.toString(),feeEth:formatEther(r.gasUsed*r.effectiveGasPrice),status:r.status,explorer:`https://sepolia.etherscan.io/tx/${h}`});
 const logs=r.logs.filter(l=>l.address.toLowerCase()===S.tokenIn.toLowerCase()).map(l=>{try{return decodeEventLog({abi:weth,...l});}catch{return null;}}).filter(Boolean) as any[];
 if(step==='fund'){if(h===hashes[0]){check('Deposit by owner',t.from.toLowerCase()===S.owner.toLowerCase()&&r.status==='success',t.from);check('Deposit event 0.00015 WETH to owner',logs.some(l=>l.eventName==='Deposit'&&l.args.dst.toLowerCase()===S.owner.toLowerCase()&&l.args.wad===AMOUNT),j(logs));}
  else{check('Transfer by owner',t.from.toLowerCase()===S.owner.toLowerCase()&&r.status==='success',t.from);check('Transfer event owner → account 0.00015 WETH',logs.some(l=>l.eventName==='Transfer'&&l.args.src.toLowerCase()===S.owner.toLowerCase()&&l.args.dst.toLowerCase()===S.account.toLowerCase()&&l.args.wad===AMOUNT),j(logs));}}
 else{check('Sent by broadcaster',t.from.toLowerCase()===S.broadcaster.toLowerCase(),t.from);check('Direct to governed account',t.to?.toLowerCase()===S.account.toLowerCase(),t.to);
  try{await confirmGoverned(c as never,{account:S.account} as never,h,[regAbi,exAbi]);check('Outer success and Bloxchain inner success',true,r.status);}catch(e){check('Outer success and Bloxchain inner success',false,String((e as Error).message).slice(0,200));}
  const exLogs=r.logs.filter(l=>l.address.toLowerCase()===executor.toLowerCase()).map(l=>{try{return decodeEventLog({abi:exAbi,...l});}catch{return null;}}).filter(Boolean) as any[];
  if(step==='intent'){const e=exLogs.find(l=>l.eventName==='IntentRegistered');check('IntentRegistered for the account',!!e&&e.args.account.toLowerCase()===S.account.toLowerCase(),j(e?.args));if(e){ev.intentId=e.args.intentId;check('Intent ACTIVE',Number(await c.readContract({address:executor,abi:exAbi,functionName:'status',args:[e.args.intentId]}))===1,'status');}}
  if(step==='approve'){check('Approval event account → executor exactly 0.00015 WETH',logs.some(l=>l.eventName==='Approval'&&l.args.src.toLowerCase()===S.account.toLowerCase()&&l.args.guy.toLowerCase()===executor.toLowerCase()&&l.args.wad===AMOUNT),j(logs));}
  if(step==='settle'){const e=exLogs.find(l=>l.eventName==='IntentSettled');check('IntentSettled',!!e,j(e?.args));const dc=exLogs.filter(l=>l.eventName==='DeltaConsumed');check('One Treasury consent consumed',dc.length===1&&dc[0].args.authority.toLowerCase()===S.signers[0].toLowerCase(),j(dc.map(d=>d.args)));
   if(e){check('Recipient is the ENS-resolved supplier',e.args.recipient.toLowerCase()===S.signers[1].toLowerCase(),e.args.recipient);check('amountIn 0.00015 WETH',e.args.amountIn===AMOUNT,String(e.args.amountIn));
    const usdc=parseAbi(['event Transfer(address indexed from,address indexed to,uint256 value)']);const out=r.logs.filter(l=>l.address.toLowerCase()===S.tokenOut.toLowerCase()).map(l=>{try{return decodeEventLog({abi:usdc,...l});}catch{return null;}}).filter(Boolean) as any[];
    const toSup=out.filter(l=>l.args.to.toLowerCase()===S.signers[1].toLowerCase()).reduce((a,l)=>a+l.args.value,0n);check('USDC Transfer to supplier equals amountOut and ≥ 6 USDC floor',toSup===e.args.amountOut&&toSup>=6_000_000n,formatUnits(toSup,6));
    check('Intent SETTLED',Number(await c.readContract({address:executor,abi:exAbi,functionName:'status',args:[e.args.intentId]}))===2,'status');
    const bn=r.blockNumber;check('Executor→router allowance reset to 0',(await c.readContract({address:S.tokenIn,abi:weth,functionName:'allowance',args:[executor,uniswap.router],blockNumber:bn}))===0n,'0');
    check('Account→executor allowance consumed to 0',(await c.readContract({address:S.tokenIn,abi:weth,functionName:'allowance',args:[S.account,executor],blockNumber:bn}))===0n,'0');
    check('Executor holds no WETH',(await c.readContract({address:S.tokenIn,abi:weth,functionName:'balanceOf',args:[executor],blockNumber:bn}))===0n,'0');}}}}
if(step==='fund'){const b=await c.readContract({address:S.tokenIn,abi:weth,functionName:'balanceOf',args:[S.account]});check('Account WETH balance ≥ 0.00015',b>=AMOUNT,formatEther(b));}
const out={transactions:txs,checks,status:checks.every(x=>x.ok)?'PASS':'FAIL',checkedAt:new Date().toISOString()};
ev.steps[step]=out;await writeFile(file,JSON.stringify(ev,null,2)+'\n');console.log(JSON.stringify(out,null,1));
