/** Read-only: current governed-account permissions (OWNER/BROADCASTER) and whitelist for the four CF functions,
 *  plus registry enrollment and broadcaster balance. Role reads are role-gated, so they are eth_calls as the owner.
 *  Usage: npx tsx scripts/check-revocation-state.ts [label] → evidence/P4-revocation-state.json (merged by label). */
import {readFile,writeFile} from 'node:fs/promises';
import {formatEther,type Abi,type Address} from 'viem';
import {sepolia} from 'viem/chains';
import {GuardController,getOfficialAddress} from '@bloxchain/sdk';
import {sepoliaClient,officialNetwork,uniswap} from '../src/adapters/bloxchain';
import {PUBLIC_SETUP as S} from '../src/setup/public-config';
import {functionDefs,ROLES,type SetupConfig} from '../src/setup/governed';
const label=process.argv[2]??'current'; // default never overwrites the recorded 'before' snapshot
const c=sepoliaClient();const ev=JSON.parse(await readFile('evidence/governed-setup.json','utf8'));
const abi=async(f:string,n:string)=>JSON.parse(await readFile(`out/${f}/${n}.json`,'utf8')).abi as Abi;
const abis={registry:await abi('PolicyRegistry.sol','PolicyRegistry'),executor:await abi('ConsentExecutor.sol','ConsentExecutor')};
const {network}=officialNetwork();
const cfg={chain:sepolia,account:S.account,owner:S.owner,broadcaster:S.broadcaster,guardDefinitions:getOfficialAddress(network,'GuardControllerDefinitions'),rbacDefinitions:getOfficialAddress(network,'RuntimeRBACDefinitions'),uniswapFactory:uniswap.factory,uniswapRouter:uniswap.router,tokenIn:S.tokenIn,tokenOut:S.tokenOut,signers:S.signers} as unknown as SetupConfig;
const contracts={registry:ev.steps.registry.address as Address,executor:ev.steps.executor.address as Address};
const block=await c.getBlockNumber();
const g=new GuardController(c,undefined,S.account,sepolia);
const perms=async(role:`0x${string}`)=>(await g.getActiveRolePermissions(role,S.owner)) as {functionSelector:string;grantedActionsBitmap:number|bigint}[];
const [o,b]=await Promise.all([perms(ROLES.OWNER_ROLE),perms(ROLES.BROADCASTER_ROLE)]);
const defs=functionDefs(cfg,contracts,abis);
const rows=await Promise.all(defs.map(async d=>{
 const wl=await g.getFunctionWhitelistTargets(d.selector as `0x${string}`,S.owner).catch(()=>[]);
 const f=(p:typeof o)=>p.filter(x=>x.functionSelector.toLowerCase()===d.selector.toLowerCase()).map(x=>Number(x.grantedActionsBitmap));
 return {label:d.label,selector:d.selector,ownerBitmap:f(o),broadcasterBitmap:f(b),whitelist:wl};
}));
const enrolled=await c.readContract({address:contracts.registry,abi:abis.registry,functionName:'enrolled',args:[S.account]}).catch(()=>'n/a');
const bal=formatEther(await c.getBalance({address:S.broadcaster})),obal=formatEther(await c.getBalance({address:S.owner}));
const out={block:block.toString(),rows,enrolled,broadcasterEth:bal,ownerEth:obal,checkedAt:new Date().toISOString()};
const file='evidence/P4-revocation-state.json';const all=JSON.parse(await readFile(file,'utf8').catch(()=>'{}'));all[label]=out;
await writeFile(file,JSON.stringify(all,null,2)+'\n');console.log(JSON.stringify(out,null,1));
