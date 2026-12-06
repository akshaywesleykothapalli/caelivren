import {foundryBinary} from './foundry-bin.mjs';
/** LOCAL FORK ONLY. Rehearses src/setup/governed.ts against a disposable fork of current Ethereum Sepolia with
 *  random throwaway Anvil accounts. Sends nothing to a public network. Fork gas is NOT predictive of Sepolia gas
 *  (anvil 1.7.1 cannot run the Amsterdam fork; osaka is used). */
import {spawn} from 'node:child_process';
import {readFile,writeFile} from 'node:fs/promises';
import assert from 'node:assert/strict';
import {createPublicClient,createWalletClient,http,type Abi,type Address,type Hex,type PublicClient} from 'viem';
import {sepolia} from 'viem/chains';
import {BasicFactory,getOfficialAddress} from '@bloxchain/sdk';
import {officialNetwork,sepoliaClient,uniswap} from '../src/adapters/bloxchain';
import {PUBLIC_SETUP} from '../src/setup/public-config';
import {functionDefs,guardRequest,roleRequest,enrollRequest,signRequest,submitSigned,mutateEnroll,deploy,readSetupState,confirmGoverned,receiptStatus,type SetupConfig,type Artifact} from '../src/setup/governed';
const port=8552,rpc=`http://127.0.0.1:${port}`;const chain={...sepolia,rpcUrls:{default:{http:[rpc]}}};
const sourceBlock=(await sepoliaClient().getBlockNumber()).toString();
const node=spawn(foundryBinary('anvil'),['--port',String(port),'--silent','--fork-url',process.env.SEPOLIA_RPC_URL||'https://ethereum-sepolia-rpc.publicnode.com','--fork-block-number',sourceBlock,'--no-storage-caching','--gas-limit','200000000','--hardfork','osaka','--mnemonic-random','--accounts','8','--timeout','20000','--retries','1'],{stdio:['ignore','ignore','pipe']});let anvilErr='';node.stderr?.on('data',d=>{anvilErr+=String(d);});
const pc=createPublicClient({chain,transport:http(rpc,{timeout:120000,retryCount:0})}) as PublicClient;
const report:{mode:string;sourceBlock:string;checkedAt:string;steps:Record<string,unknown>[];status:string;error?:string}={mode:'local-sepolia-fork rehearsal (disposable accounts; not public evidence)',sourceBlock,checkedAt:new Date().toISOString(),steps:[],status:'RUNNING'};
const art=async(f:string,n:string):Promise<Artifact>=>{const j=JSON.parse(await readFile(`out/${f}/${n}.json`,'utf8'));return {abi:j.abi as Abi,bytecode:j.bytecode.object as Hex};};
try{
 for(let i=0;;i++){try{await pc.getChainId();break;}catch{if(i>480||node.exitCode!==null)throw new Error('Local fork did not start: '+anvilErr.slice(0,300));await new Promise(r=>setTimeout(r,250));}}
 const addrs=await createWalletClient({chain,transport:http(rpc)}).getAddresses();
 const [owner,broadcaster,recovery,t,s,sec]=addrs as Address[];for(const a of addrs)assert(!(await pc.getCode({address:a})),'random dev account unexpectedly has code');
 const w=(a:Address)=>createWalletClient({chain,account:a,transport:http(rpc,{timeout:120000,retryCount:0})});
 const ow=w(owner),bw=w(broadcaster);const {network,mint,gas}=officialNetwork();
 const created=await new BasicFactory(pc,ow,mint.factory,chain,gas).cloneBlox({initialOwner:owner,broadcaster,recovery,timeLockPeriodSec:86400n},{from:owner,gas});
 const account=new BasicFactory(pc,undefined,mint.factory,chain,gas).cloneAddressFromReceipt(await pc.waitForTransactionReceipt({hash:created.hash}));assert(account);
 const cfg:SetupConfig={chain,account,owner,broadcaster,guardDefinitions:getOfficialAddress(network,'GuardControllerDefinitions') as Address,rbacDefinitions:getOfficialAddress(network,'RuntimeRBACDefinitions') as Address,uniswapFactory:uniswap.factory,uniswapRouter:uniswap.router,tokenIn:PUBLIC_SETUP.tokenIn,tokenOut:PUBLIC_SETUP.tokenOut,signers:[t,s,sec]};
 const step=(name:string,data:Record<string,unknown>)=>{report.steps.push({name,...data});console.log('✓',name);};
 const regArt=await art('PolicyRegistry.sol','PolicyRegistry'),exArt=await art('ConsentExecutor.sol','ConsentExecutor');const abis={registry:regArt.abi,executor:exArt.abi};
 const g=async(h:Hex)=>(await pc.getTransactionReceipt({hash:h})).gasUsed.toString();
 const reg=await deploy(pc,ow,cfg,regArt,[]);step('1 deploy PolicyRegistry',{address:reg.address,forkGas:await g(reg.hash)});
 const ex=await deploy(pc,ow,cfg,exArt,[reg.address,cfg.uniswapFactory,cfg.uniswapRouter]);step('2 deploy ConsentExecutor',{address:ex.address,forkGas:await g(ex.hash)});
 const c={registry:reg.address,executor:ex.address};let st=await readSetupState(pc,cfg,c,abis);assert.equal((st.executorWiring as {ok:boolean}).ok,true);
 step('3 fund broadcaster',{note:'skipped on fork: dev accounts pre-funded'});
 const defs=functionDefs(cfg,c,abis);
 const greq=guardRequest(pc,cfg,defs);const gh=await submitSigned(pc,bw,cfg,greq,await signRequest(pc,ow,cfg,greq));await confirmGoverned(pc,cfg,gh,[regArt.abi,exArt.abi]);
 st=await readSetupState(pc,cfg,c,abis);assert.equal(st.guardConfigured,true);step('4 guard batch (owner signs, broadcaster submits)',{forkGas:await g(gh),whitelist:st.whitelist});
 const rreq=roleRequest(pc,cfg,defs);const rh=await submitSigned(pc,bw,cfg,rreq,await signRequest(pc,ow,cfg,rreq));await confirmGoverned(pc,cfg,rh,[regArt.abi,exArt.abi]);step('5 role batch',{forkGas:await g(rh)});
 const ereq=enrollRequest(cfg,c,regArt.abi);const signed=await signRequest(pc,ow,cfg,ereq);
 const m=await receiptStatus(pc,await submitSigned(pc,bw,cfg,ereq,mutateEnroll(signed,cfg,c,regArt.abi),{expectRevert:true,gas:30_000_000n}));
 assert.equal(m.status,'reverted');assert.equal((await readSetupState(pc,cfg,c,abis)).enrolled,false);step('6a REJECTED: mutated enroll params with original owner signature',{receipt:m.status,forkGas:m.gasUsed.toString()});
 const o=await receiptStatus(pc,await submitSigned(pc,ow,cfg,ereq,signed,{expectRevert:true,gas:30_000_000n}));
 assert.equal(o.status,'reverted');assert.equal((await readSetupState(pc,cfg,c,abis)).enrolled,false);step('6b REJECTED: owner (no broadcaster role) submits valid signed enroll',{receipt:o.status,forkGas:o.gasUsed.toString()});
 const eh=await submitSigned(pc,bw,cfg,ereq,signed);await confirmGoverned(pc,cfg,eh,[regArt.abi,exArt.abi]);
 assert.equal((await readSetupState(pc,cfg,c,abis)).enrolled,true);step('6c ALLOWED: broadcaster submits owner-signed enroll',{forkGas:await g(eh)});
 const rp=await receiptStatus(pc,await submitSigned(pc,bw,cfg,ereq,signed,{expectRevert:true,gas:30_000_000n}));
 assert.equal(rp.status,'reverted');step('6d REJECTED: replay of consumed signed enroll',{receipt:rp.status,forkGas:rp.gasUsed.toString()});
 report.status='PASS';
}catch(e){report.status='FAIL';report.error=e instanceof Error?(('shortMessage' in e?String((e as {shortMessage:unknown}).shortMessage):e.message)).replace(/https?:\/\/\S+/g,'[rpc]').slice(0,600):String(e);console.error(e);process.exitCode=1;}
finally{node.kill('SIGTERM');await writeFile('evidence/governed-setup-rehearsal.json',JSON.stringify(report,(_,v)=>typeof v==='bigint'?v.toString():v,2)+'\n');console.log(report.status);}
