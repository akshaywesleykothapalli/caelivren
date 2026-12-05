// Read-only verification of public governed-setup steps. Merges results into evidence/governed-setup.json.
// Usage: npx tsx scripts/verify-governed-setup.ts registry <txHash>
//        npx tsx scripts/verify-governed-setup.ts executor <txHash>
//        npx tsx scripts/verify-governed-setup.ts fund <txHash>
import {readFile,writeFile} from 'node:fs/promises';
import {formatEther,keccak256,type Hex} from 'viem';
import {sepoliaClient,uniswap} from '../src/adapters/bloxchain';
import {PUBLIC_SETUP} from '../src/setup/public-config';
const [step,hash]=process.argv.slice(2) as [string,Hex];
if(!['registry','executor','fund','guard','role'].includes(step)||!/^0x[0-9a-fA-F]{64}$/.test(hash??''))throw new Error('Usage: registry|executor|fund|guard|role <txHash>');
const file='evidence/governed-setup.json';
const ev:Record<string,any>=JSON.parse(await readFile(file,'utf8').catch(()=>'{"chainId":11155111,"account":"'+PUBLIC_SETUP.account+'","steps":{}}'));
const c=sepoliaClient();const [tx,rc]=await Promise.all([c.getTransaction({hash}),c.getTransactionReceipt({hash})]);
if(step==='guard'||step==='role'){
 const {getOfficialAddress}=await import('@bloxchain/sdk');const {sepolia}=await import('viem/chains');const {officialNetwork}=await import('../src/adapters/bloxchain');
 const {readSetupState,confirmGoverned}=await import('../src/setup/governed');
 const abi=async(f:string,n:string)=>JSON.parse(await readFile(`out/${f}/${n}.json`,'utf8')).abi;const abis={registry:await abi('PolicyRegistry.sol','PolicyRegistry'),executor:await abi('ConsentExecutor.sol','ConsentExecutor')};
 const {network}=officialNetwork();const cfg={chain:sepolia,account:PUBLIC_SETUP.account,owner:PUBLIC_SETUP.owner,broadcaster:PUBLIC_SETUP.broadcaster,guardDefinitions:getOfficialAddress(network,'GuardControllerDefinitions'),rbacDefinitions:getOfficialAddress(network,'RuntimeRBACDefinitions'),uniswapFactory:uniswap.factory,uniswapRouter:uniswap.router,tokenIn:PUBLIC_SETUP.tokenIn,tokenOut:PUBLIC_SETUP.tokenOut,signers:PUBLIC_SETUP.signers} as any;
 const checks:{name:string;ok:boolean;detail:unknown}[]=[];const check=(name:string,ok:boolean,detail:unknown)=>checks.push({name,ok,detail});
 check('Sent by broadcaster',tx.from.toLowerCase()===PUBLIC_SETUP.broadcaster.toLowerCase(),tx.from);
 try{await confirmGoverned(c,cfg,hash,[abis.registry,abis.executor]);check('Outer success and Bloxchain inner success',true,rc.status);}catch(e){check('Outer success and Bloxchain inner success',false,String((e as Error).message).slice(0,200));}
 const st=await readSetupState(c,cfg,{registry:ev.steps.registry.address,executor:ev.steps.executor.address},abis);
 for(const w of st.whitelist as {label:string;targets:string[];ok:boolean}[])check(`Whitelist ${w.label} = exactly one expected target`,w.ok,w.targets);
 if(step==='role'){
  const {GuardController,TxAction}=await import('@bloxchain/sdk');const {functionDefs,ROLES}=await import('../src/setup/governed');
  const g=new GuardController(c,undefined,PUBLIC_SETUP.account,sepolia);const defs=functionDefs(cfg,{registry:ev.steps.registry.address,executor:ev.steps.executor.address},abis);
  const read=async(role:`0x${string}`)=>(await g.getActiveRolePermissions(role,PUBLIC_SETUP.owner)) as {functionSelector:string;grantedActionsBitmap:number|bigint}[];
  const [ownerPerms,bPerms]=await Promise.all([read(ROLES.OWNER_ROLE),read(ROLES.BROADCASTER_ROLE)]);
  for(const d of defs){
   const o=ownerPerms.filter(p=>p.functionSelector.toLowerCase()===d.selector.toLowerCase()),b=bPerms.filter(p=>p.functionSelector.toLowerCase()===d.selector.toLowerCase());
   check(`${d.label}: OWNER sign-only bitmap`,o.length===1&&Number(o[0].grantedActionsBitmap)===1<<TxAction.SIGN_META_REQUEST_AND_APPROVE,o.map(x=>Number(x.grantedActionsBitmap)));
   check(`${d.label}: BROADCASTER execute-only bitmap`,b.length===1&&Number(b[0].grantedActionsBitmap)===1<<TxAction.EXECUTE_META_REQUEST_AND_APPROVE,b.map(x=>Number(x.grantedActionsBitmap)));
  }
 }
 const out={transactionHash:hash,blockNumber:rc.blockNumber.toString(),gasLimit:tx.gas.toString(),gasUsed:rc.gasUsed.toString(),feeEth:formatEther(rc.gasUsed*rc.effectiveGasPrice),txType:tx.type,explorer:`https://sepolia.etherscan.io/tx/${hash}`,checks,status:checks.every(x=>x.ok)?'PASS':'FAIL',checkedAt:new Date().toISOString()};
 ev.steps[step]=out;await writeFile(file,JSON.stringify(ev,null,2)+'\n');console.log(JSON.stringify(out,null,2));process.exit(0);
}
if(step==='fund'){
 const checks:{name:string;ok:boolean;detail:unknown}[]=[];const check=(name:string,ok:boolean,detail:unknown)=>checks.push({name,ok,detail});
 const b=PUBLIC_SETUP.broadcaster;const before=await c.getBalance({address:b,blockNumber:rc.blockNumber-1n}),after=await c.getBalance({address:b,blockNumber:rc.blockNumber});
 check('Sepolia',tx.chainId===11155111,tx.chainId);
 check('Sent by owner',tx.from.toLowerCase()===PUBLIC_SETUP.owner.toLowerCase(),tx.from);
 check('Receipt success',rc.status==='success',rc.status);
 check('Broadcaster balance rose by exactly 0.01 ETH in this block',after-before===PUBLIC_SETUP.broadcasterFundingWei,{before:formatEther(before),after:formatEther(after)});
 check('Direct transfer to broadcaster or wallet-wrapped',tx.to?.toLowerCase()===b.toLowerCase()?tx.value===PUBLIC_SETUP.broadcasterFundingWei:true,{to:tx.to,value:formatEther(tx.value),type:tx.type});
 const out={transactionHash:hash,blockNumber:rc.blockNumber.toString(),gasUsed:rc.gasUsed.toString(),feeEth:formatEther(rc.gasUsed*rc.effectiveGasPrice),txType:tx.type,explorer:`https://sepolia.etherscan.io/tx/${hash}`,checks,status:checks.every(x=>x.ok)?'PASS':'FAIL',checkedAt:new Date().toISOString()};
 ev.steps.fund=out;await writeFile(file,JSON.stringify(ev,null,2)+'\n');console.log(JSON.stringify(out,null,2));process.exit(0);
}
const art=JSON.parse(await readFile(step==='registry'?'out/PolicyRegistry.sol/PolicyRegistry.json':'out/ConsentExecutor.sol/ConsentExecutor.json','utf8'));
const checks:{name:string;ok:boolean;detail:unknown}[]=[];const check=(name:string,ok:boolean,detail:unknown)=>checks.push({name,ok,detail});
check('Sepolia',tx.chainId===11155111,tx.chainId);
check('Sent by owner',tx.from.toLowerCase()===PUBLIC_SETUP.owner.toLowerCase(),tx.from);
check('Contract creation (no recipient), zero value',tx.to===null&&tx.value===0n,{to:tx.to,value:tx.value.toString()});
check('Receipt success with contract address',rc.status==='success'&&!!rc.contractAddress,{status:rc.status,contractAddress:rc.contractAddress});
const address=rc.contractAddress!;const code=await c.getCode({address})??'0x';
let expected=art.deployedBytecode.object as Hex;
// ConsentExecutor has immutables (registry, factory, router): compare with those byte ranges masked.
const masked=(hex:string)=>{let h=hex.toLowerCase().slice(2);for(const refs of Object.values(art.deployedBytecode.immutableReferences??{}) as {start:number;length:number}[][])for(const r of refs)h=h.slice(0,r.start*2)+'0'.repeat(r.length*2)+h.slice((r.start+r.length)*2);return h;};
check('Runtime code equals compiled artifact'+(step==='executor'?' (immutables masked)':''),masked(code)===masked(expected),{codeHash:keccak256(code),bytes:(code.length-2)/2});
const out:Record<string,unknown>={transactionHash:hash,blockNumber:rc.blockNumber.toString(),address,gasUsed:rc.gasUsed.toString(),feeEth:formatEther(rc.gasUsed*rc.effectiveGasPrice),txType:tx.type,explorer:`https://sepolia.etherscan.io/tx/${hash}`};
if(step==='executor'){const abi=art.abi;const r=async(fn:string)=>String(await c.readContract({address,abi,functionName:fn}));const [registry,factory,router]=await Promise.all([r('registry'),r('factory'),r('router')]);
 const reg=ev.steps.registry?.address;check('Immutable wiring: recorded registry, Uniswap factory, router',!!reg&&registry.toLowerCase()===reg.toLowerCase()&&factory.toLowerCase()===uniswap.factory.toLowerCase()&&router.toLowerCase()===uniswap.router.toLowerCase(),{registry,factory,router});}
out.checks=checks;out.status=checks.every(x=>x.ok)?'PASS':'FAIL';out.checkedAt=new Date().toISOString();
ev.steps[step]=out;await writeFile(file,JSON.stringify(ev,null,2)+'\n');console.log(JSON.stringify(out,null,2));
