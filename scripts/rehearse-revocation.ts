import {foundryBinary} from './foundry-bin.mjs';
/** LOCAL FORK ONLY. Rehearses permission revocation on a disposable fork of current Sepolia with random throwaway
 *  Anvil accounts: builds the same governed setup as P1 (account, guard, roles, enroll), then
 *  R1 revokes PolicyRegistry.enroll only and checks a fresh owner-signed enroll is refused while registerIntent still works;
 *  R2 revokes the remaining three and checks registerIntent is refused. Sends nothing to a public network.
 *  Output: evidence/P4-revocation-rehearsal.json (not public evidence). */
import {spawn} from 'node:child_process';
import {readFile,writeFile} from 'node:fs/promises';
import assert from 'node:assert/strict';
import {createPublicClient,createWalletClient,http,type Abi,type Address,type Hex,type PublicClient} from 'viem';
import {sepolia} from 'viem/chains';
import {BasicFactory,GuardController,getOfficialAddress} from '@bloxchain/sdk';
import {officialNetwork,sepoliaClient,uniswap} from '../src/adapters/bloxchain';
import {PUBLIC_SETUP} from '../src/setup/public-config';
import {functionDefs,guardRequest,roleRequest,revokeRequest,enrollRequest,callRequest,signRequest,simulateGovernedCall,submitSigned,deploy,readSetupState,confirmGoverned,receiptStatus,ROLES,ENROLL_POLICY,type SetupConfig,type Artifact} from '../src/setup/governed';
import {buildHard,pools} from '../src/swap/live';
const port=8554,rpc=`http://127.0.0.1:${port}`;const chain={...sepolia,rpcUrls:{default:{http:[rpc]}}};
const sourceBlock=((await sepoliaClient().getBlockNumber())-3n).toString(); // a few blocks back: load-balanced RPC nodes may not have the head yet
const node=spawn(foundryBinary('anvil'),['--port',String(port),'--silent','--fork-url',process.env.SEPOLIA_RPC_URL||'https://ethereum-sepolia-rpc.publicnode.com','--fork-block-number',sourceBlock,'--no-storage-caching','--gas-limit','200000000','--hardfork','osaka','--mnemonic-random','--accounts','8','--timeout','20000','--retries','1'],{stdio:['ignore','ignore','pipe']});let anvilErr='';node.stderr?.on('data',d=>{anvilErr+=String(d);});
const pc=createPublicClient({chain,transport:http(rpc,{timeout:120000,retryCount:0})}) as PublicClient;
const report:{mode:string;sourceBlock:string;checkedAt:string;steps:Record<string,unknown>[];status:string;error?:string}={mode:'local-sepolia-fork rehearsal (disposable accounts; not public evidence)',sourceBlock,checkedAt:new Date().toISOString(),steps:[],status:'RUNNING'};
const art=async(f:string,n:string):Promise<Artifact>=>{const j=JSON.parse(await readFile(`out/${f}/${n}.json`,'utf8'));return {abi:j.abi as Abi,bytecode:j.bytecode.object as Hex};};
const step=(name:string,data:Record<string,unknown>={})=>{report.steps.push({name,...data});console.log('✓',name);};
const errName=(e:unknown)=>{const m=String((e as {shortMessage?:string;message?:string}).shortMessage??(e as Error).message??e);const k=m.match(/(NoPermission|AlreadyEnrolled|[A-Z][A-Za-z]+\([^)]*\))/);return k?k[0]:m.replace(/https?:\/\/\S+/g,'[rpc]').slice(0,160);};
try{
 for(let i=0;;i++){try{await pc.getChainId();break;}catch{if(i>480||node.exitCode!==null)throw new Error('Local fork did not start: '+anvilErr.slice(0,300));await new Promise(r=>setTimeout(r,250));}}
 const addrs=await createWalletClient({chain,transport:http(rpc)}).getAddresses();
 const [owner,broadcaster,recovery,t,s,sec]=addrs as Address[];
 const w=(a:Address)=>createWalletClient({chain,account:a,transport:http(rpc,{timeout:120000,retryCount:0})});
 const ow=w(owner),bw=w(broadcaster);const {network,mint,gas}=officialNetwork();
 const created=await new BasicFactory(pc,ow,mint.factory,chain,gas).cloneBlox({initialOwner:owner,broadcaster,recovery,timeLockPeriodSec:86400n},{from:owner,gas});
 const account=new BasicFactory(pc,undefined,mint.factory,chain,gas).cloneAddressFromReceipt(await pc.waitForTransactionReceipt({hash:created.hash}));assert(account);
 const cfg:SetupConfig={chain,account,owner,broadcaster,guardDefinitions:getOfficialAddress(network,'GuardControllerDefinitions') as Address,rbacDefinitions:getOfficialAddress(network,'RuntimeRBACDefinitions') as Address,uniswapFactory:uniswap.factory,uniswapRouter:uniswap.router,tokenIn:PUBLIC_SETUP.tokenIn,tokenOut:PUBLIC_SETUP.tokenOut,signers:[t,s,sec]};
 const regArt=await art('PolicyRegistry.sol','PolicyRegistry'),exArt=await art('ConsentExecutor.sol','ConsentExecutor');const abis={registry:regArt.abi,executor:exArt.abi};
 const reg=await deploy(pc,ow,cfg,regArt,[]);const ex=await deploy(pc,ow,cfg,exArt,[reg.address,cfg.uniswapFactory,cfg.uniswapRouter]);const c={registry:reg.address,executor:ex.address};
 const defs=functionDefs(cfg,c,abis);const abisList=[regArt.abi,exArt.abi];
 const run=async(req:ReturnType<typeof guardRequest>)=>{const h=await submitSigned(pc,bw,cfg,req,await signRequest(pc,ow,cfg,req));await confirmGoverned(pc,cfg,h,abisList);return (await pc.getTransactionReceipt({hash:h})).gasUsed.toString();};
 await run(guardRequest(pc,cfg,defs));await run(roleRequest(pc,cfg,defs));await run(enrollRequest(cfg,c,regArt.abi));
 assert.equal((await readSetupState(pc,cfg,c,abis)).enrolled,true);step('Setup as P1: account, guard, roles, enroll',{account});
 const g=new GuardController(pc,undefined,account,chain);
 const granted=async()=>{const [o,b]=await Promise.all([ROLES.OWNER_ROLE,ROLES.BROADCASTER_ROLE].map(r=>g.getActiveRolePermissions(r,owner) as Promise<{functionSelector:string}[]>));return defs.map(d=>({label:d.label,owner:o.some(x=>x.functionSelector.toLowerCase()===d.selector.toLowerCase()),broadcaster:b.some(x=>x.functionSelector.toLowerCase()===d.selector.toLowerCase())}));};
 // R1: enroll only
 const r1=revokeRequest(pc,cfg,defs.filter(d=>d.label==='PolicyRegistry.enroll'));const r1Gas=await run(r1);
 const after1=await granted();assert.deepEqual(after1.map(x=>[x.owner,x.broadcaster]),[[false,false],[true,true],[true,true],[true,true]]);
 step('R1 revoke enroll from OWNER and BROADCASTER (one role batch)',{forkGas:r1Gas,permissions:after1});
 const e2=enrollRequest(cfg,c,regArt.abi,ENROLL_POLICY.maxInput*2n);const e2s=await signRequest(pc,ow,cfg,e2);
 let e2Err='submitted';try{await submitSigned(pc,bw,cfg,e2,e2s);}catch(e){e2Err=errName(e);}
 assert.notEqual(e2Err,'submitted');assert.match(e2Err,/NoPermission/);
 const e2Sim=await simulateGovernedCall(pc,cfg,e2s,broadcaster);assert.equal(e2Sim,'NoPermission');
 step('R1 refusal: fresh owner-signed enroll, broadcaster submits (simulation)',{result:e2Err,simulateGovernedCall:e2Sim});
 const fee=await pools(pc,uniswap.factory,cfg.tokenIn,cfg.tokenOut,await pc.getBlockNumber());const now=(await pc.getBlock()).timestamp;
 const hard=buildHard(account,s,cfg.tokenIn,cfg.tokenOut,fee,now);
 const ri=callRequest('registerIntent','registerIntent',ex.address,exArt.abi,'registerIntent',[hard],[]);const riSigned=await signRequest(pc,ow,cfg,ri);const riSim=await simulateGovernedCall(pc,cfg,riSigned,broadcaster);assert.equal(riSim,'OK');
 const riH=await submitSigned(pc,bw,cfg,ri,riSigned);await confirmGoverned(pc,cfg,riH,abisList);const riGas=(await pc.getTransactionReceipt({hash:riH})).gasUsed.toString();
 step('R1 control: registerIntent still allowed',{forkGas:riGas,simulateGovernedCall:riSim});
 // R2: the remaining three
 const r2=revokeRequest(pc,cfg,defs.filter(d=>d.label!=='PolicyRegistry.enroll'));const r2Gas=await run(r2);
 const after2=await granted();assert(after2.every(x=>!x.owner&&!x.broadcaster));
 step('R2 revoke registerIntent, WETH.approve, settle (one role batch)',{forkGas:r2Gas,permissions:after2});
 const ri2=callRequest('registerIntent','registerIntent',ex.address,exArt.abi,'registerIntent',[hard],[]);const ri2s=await signRequest(pc,ow,cfg,ri2);
 let ri2Err='submitted';try{await submitSigned(pc,bw,cfg,ri2,ri2s);}catch(e){ri2Err=errName(e);}
 assert.match(ri2Err,/NoPermission/);step('R2 refusal: registerIntent after full revocation (simulation)',{result:ri2Err});
 const mined=await receiptStatus(pc,await submitSigned(pc,bw,cfg,ri2,ri2s,{expectRevert:true,gas:30_000_000n}));
 assert.equal(mined.status,'reverted');step('R2 refusal mined on fork (reverted receipt)',{receipt:mined.status,forkGas:mined.gasUsed.toString()});
 report.status='PASS';
}catch(e){report.status='FAIL';report.error=errName(e);console.error(e);process.exitCode=1;}
finally{node.kill('SIGTERM');await writeFile('evidence/P4-revocation-rehearsal.json',JSON.stringify(report,(_,v)=>typeof v==='bigint'?v.toString():v,2)+'\n');console.log(report.status);}
