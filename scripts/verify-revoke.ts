/** Read-only verification of the public R1 revocation (and optional 7b refusal result reported by the panel).
 *  Usage: npx tsx scripts/verify-revoke.ts <txHash> → merges steps.revoke into evidence/governed-setup.json. */
import {readFile,writeFile} from 'node:fs/promises';
import {formatEther,type Abi,type Address,type Hex} from 'viem';
import {sepolia} from 'viem/chains';
import {GuardController,getOfficialAddress} from '@bloxchain/sdk';
import {sepoliaClient,officialNetwork,uniswap} from '../src/adapters/bloxchain';
import {PUBLIC_SETUP as S} from '../src/setup/public-config';
import {functionDefs,confirmGoverned,ROLES,type SetupConfig} from '../src/setup/governed';
const hash=process.argv[2] as Hex;if(!/^0x[0-9a-fA-F]{64}$/.test(hash??''))throw new Error('Usage: verify-revoke.ts <txHash>');
const file='evidence/governed-setup.json';const ev=JSON.parse(await readFile(file,'utf8'));
const abi=async(f:string,n:string)=>JSON.parse(await readFile(`out/${f}/${n}.json`,'utf8')).abi as Abi;
const abis={registry:await abi('PolicyRegistry.sol','PolicyRegistry'),executor:await abi('ConsentExecutor.sol','ConsentExecutor')};
const {network}=officialNetwork();
const cfg={chain:sepolia,account:S.account,owner:S.owner,broadcaster:S.broadcaster,guardDefinitions:getOfficialAddress(network,'GuardControllerDefinitions'),rbacDefinitions:getOfficialAddress(network,'RuntimeRBACDefinitions'),uniswapFactory:uniswap.factory,uniswapRouter:uniswap.router,tokenIn:S.tokenIn,tokenOut:S.tokenOut,signers:S.signers} as unknown as SetupConfig;
const c=sepoliaClient();const [tx,rc]=await Promise.all([c.getTransaction({hash}),c.getTransactionReceipt({hash})]);
const checks:{name:string;ok:boolean;detail:unknown}[]=[];const check=(name:string,ok:boolean,detail:unknown)=>checks.push({name,ok,detail});
check('Sepolia',tx.chainId===11155111,tx.chainId);
check('Sent by broadcaster',tx.from.toLowerCase()===S.broadcaster.toLowerCase(),tx.from);
check('Direct to governed account',tx.to?.toLowerCase()===S.account.toLowerCase(),tx.to);
try{await confirmGoverned(c,cfg,hash,[abis.registry,abis.executor]);check('Outer success and Bloxchain inner success',true,rc.status);}catch(e){check('Outer success and Bloxchain inner success',false,String((e as Error).message).slice(0,200));}
const g=new GuardController(c,undefined,S.account,sepolia);
const [o,b]=await Promise.all([ROLES.OWNER_ROLE,ROLES.BROADCASTER_ROLE].map(r=>g.getActiveRolePermissions(r,S.owner) as Promise<{functionSelector:string;grantedActionsBitmap:number|bigint}[]>));
const defs=functionDefs(cfg,{registry:ev.steps.registry.address,executor:ev.steps.executor.address},abis);
for(const d of defs){const sel=d.selector.toLowerCase();const has=(p:typeof o)=>p.some(x=>x.functionSelector.toLowerCase()===sel);
 if(d.label==='PolicyRegistry.enroll')check(`${d.label}: removed from OWNER and BROADCASTER`,!has(o)&&!has(b),{owner:has(o),broadcaster:has(b)});
 else check(`${d.label}: still OWNER sign + BROADCASTER execute`,has(o)&&has(b),{owner:has(o),broadcaster:has(b)});}
const out={transactionHash:hash,blockNumber:rc.blockNumber.toString(),gasLimit:tx.gas.toString(),gasUsed:rc.gasUsed.toString(),feeEth:formatEther(rc.gasUsed*rc.effectiveGasPrice),explorer:`https://sepolia.etherscan.io/tx/${hash}`,checks,status:checks.every(x=>x.ok)?'PASS':'FAIL',checkedAt:new Date().toISOString()};
ev.steps.revoke=out;await writeFile(file,JSON.stringify(ev,null,2)+'\n');console.log(JSON.stringify(out,null,2));
