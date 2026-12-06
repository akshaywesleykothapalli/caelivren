import {foundryBinary} from './foundry-bin.mjs';
// P1 diagnostic: simulate official BasicAccount creation with the real public role addresses on a
// disposable local fork of current Ethereum Sepolia. Impersonation exists only on the local fork.
// Sends nothing to a public network and needs no key.
import {spawn} from 'node:child_process';
import {writeFile} from 'node:fs/promises';
import {createPublicClient,createTestClient,createWalletClient,http,encodeFunctionData,parseAbi,type Address} from 'viem';
import {sepolia} from 'viem/chains';const anvil={...sepolia,rpcUrls:{default:{http:['http://127.0.0.1:8549']}}};
import {assertOwnedAccount,BasicFactory} from '@bloxchain/sdk';
import {officialNetwork,sepoliaClient} from '../src/adapters/bloxchain';
const roles={owner:'0x6A1eF9a9BEd3416FcECB75e0F7E6C210B2Ab493f',broadcaster:'0x6E99Df9334aeA3988403Ee53abB2327741652dE6',recovery:'0x1Aa33f84062d115c710bF9423fe82EbC43328752'} as const satisfies Record<string,Address>;
const {mint,gas}=officialNetwork();const pub=sepoliaClient();const sourceBlock=(await pub.getBlockNumber()).toString();
const port=8549,rpc=`http://127.0.0.1:${port}`;
const node=spawn(foundryBinary('anvil'),['--port',String(port),'--silent','--fork-url',process.env.SEPOLIA_RPC_URL||'https://ethereum-sepolia-rpc.publicnode.com','--fork-block-number',sourceBlock,'--no-storage-caching','--gas-limit','200000000','--hardfork','osaka','--timeout','20000','--retries','1'],{stdio:'ignore'});
const pc=createPublicClient({chain:anvil,transport:http(rpc,{timeout:120000,retryCount:0})});
const report:Record<string,unknown>={mode:'local-sepolia-fork (diagnostic only, not public evidence)',sourceChainId:11155111,sourceBlock,checkedAt:new Date().toISOString(),factory:mint.factory,catalogSendGas:gas.toString(),roles,checks:[] as unknown[]};
const checks=report.checks as unknown[];
const data=encodeFunctionData({abi:parseAbi(['function cloneBlox(address,address,address,uint256) returns(address)']),functionName:'cloneBlox',args:[roles.owner,roles.broadcaster,roles.recovery,86400n]});
try{
 for(let i=0;;i++){try{await pc.getChainId();break;}catch{if(i>120||node.exitCode!==null)throw new Error('Local fork did not start.');await new Promise(r=>setTimeout(r,250));}}
 report.forkChainId=await pc.getChainId();
 for(const g of [16777216n,50000000n,gas]){try{const r=await pc.call({account:roles.owner,to:mint.factory,data,gas:g});checks.push({name:`eth_call gas ${g}`,status:'OK',returned:r.data});}catch(e:any){checks.push({name:`eth_call gas ${g}`,status:'REVERT',detail:String(e.details??e.shortMessage??e).slice(0,200)});}}
 try{checks.push({name:'estimateGas (fork, uncapped)',status:'OK',gas:(await pc.estimateGas({account:roles.owner,to:mint.factory,data,value:0n})).toString()});}catch(e:any){checks.push({name:'estimateGas (fork, uncapped)',status:'REVERT',detail:String(e.details??e.shortMessage??e).slice(0,200)});}
 const tc=createTestClient({chain:anvil,mode:'anvil',transport:http(rpc)});await tc.impersonateAccount({address:roles.owner});
 const w=createWalletClient({chain:anvil,account:roles.owner,transport:http(rpc,{timeout:120000,retryCount:0})});
 const factory=new BasicFactory(pc,w,mint.factory,anvil,gas);
 // Mirror the app's raw wallet request (catalog gas limit) with public-network fee estimates.
 const fees=await pub.estimateFeesPerGas();report.publicFees={maxFeePerGas:fees.maxFeePerGas.toString(),maxPriorityFeePerGas:fees.maxPriorityFeePerGas.toString(),reserveWeiAtCatalogGas:(fees.maxFeePerGas*gas).toString()};
 const hash=await w.sendTransaction({to:mint.factory,data,value:0n,gas,maxFeePerGas:fees.maxFeePerGas,maxPriorityFeePerGas:fees.maxPriorityFeePerGas});
 const sent={hash};const rc=await pc.waitForTransactionReceipt({hash:sent.hash});const account=factory.cloneAddressFromReceipt(rc);
 const ownerBefore=await pub.getBalance({address:roles.owner,blockNumber:BigInt(sourceBlock)}),ownerAfter=await pc.getBalance({address:roles.owner});
 checks.push({name:'Impersonated creation on fork with real roles',status:rc.status==='success'?'PASS':'FAIL',gasUsed:rc.gasUsed.toString(),effectiveGasPrice:rc.effectiveGasPrice.toString(),costWei:(ownerBefore-ownerAfter).toString(),predictedAccount:account});
 if(account){await assertOwnedAccount(pc,account,roles.owner);const abi=parseAbi(['function owner() view returns(address)','function getBroadcasters() view returns(address[])','function getRecovery() view returns(address)','function getTimeLockPeriodSec() view returns(uint256)']);
  const reads:Record<string,unknown>={};for(const fn of ['owner','getBroadcasters','getRecovery','getTimeLockPeriodSec'] as const){try{reads[fn]=String(await pc.readContract({address:account,abi,functionName:fn} as any));}catch(e:any){reads[fn]='unreadable: '+String(e.shortMessage??e).slice(0,80);}}
  checks.push({name:'Fork account role reads',status:'INFO',reads});}
 report.status='DONE';
}catch(e:any){report.status='FAILED';report.error=String(e.shortMessage??e.message??e).slice(0,400);}
finally{node.kill('SIGTERM');}
await writeFile('evidence/creation-diagnosis.json',JSON.stringify(report,(_,v)=>typeof v==='bigint'?v.toString():v,2)+'\n');console.log(JSON.stringify(report,(_,v)=>typeof v==='bigint'?v.toString():v,2));
