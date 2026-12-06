import {foundryBinary} from './foundry-bin.mjs';
import {spawn} from 'node:child_process';
import {readFile,writeFile} from 'node:fs/promises';
import assert from 'node:assert/strict';
import {createPublicClient,createWalletClient,http,parseGwei,type Address,type Hex} from 'viem';
import {anvil} from 'viem/chains';
import {BasicFactory,SecureOwnable,MetaTransactionSigner,assertOwnedAccount,getOfficialAddress,metaTxDeadlineFor,updateRecoveryExecutionParams,SECURITY_FUNCTION_SELECTORS,OPERATION_TYPES,TxAction} from '@bloxchain/sdk';
import {basicAccountAbi} from '@bloxchain/sdk/abi';
import {forkSettlement} from './fork-settlement';
import {officialNetwork} from '../src/adapters/bloxchain';
const evidence=JSON.parse(await readFile('evidence/integration-preflight.json','utf8'));
const sourceBlock=evidence.blockNumber;const port=8548;const rpc=`http://127.0.0.1:${port}`;
const node=spawn(foundryBinary('anvil'),['--port',String(port),'--silent','--fork-url',process.env.SEPOLIA_RPC_URL||'https://ethereum-sepolia-rpc.publicnode.com','--fork-block-number',sourceBlock,'--no-storage-caching','--chain-id','31337','--gas-limit','150000000','--hardfork','osaka','--timeout','10000','--retries','1'],{stdio:'ignore'});
const pc=createPublicClient({chain:anvil,transport:http(rpc,{timeout:20000,retryCount:0})});
const report:{mode:string;sourceChainId:number;sourceBlock:string;localChainId:number;checkedAt:string;checks:Record<string,unknown>[];status:string;error?:string}={mode:'local-sepolia-fork',sourceChainId:11155111,sourceBlock,localChainId:31337,checkedAt:new Date().toISOString(),checks:[],status:'RUNNING'};
await writeFile('evidence/bloxchain-fork.json',JSON.stringify(report,null,2)+'\n');
try{
 let ready=false;for(let i=0;i<80;i++){if(node.exitCode!==null)throw new Error('Local fork process exited.');try{await pc.getChainId();ready=true;break;}catch{await new Promise(r=>setTimeout(r,250));}}assert(ready,'Local fork did not start.');
 const baseWallet=createWalletClient({chain:anvil,transport:http(rpc)});const addresses=await baseWallet.getAddresses();
 const owner=addresses[0],broadcaster=addresses[1],recovery=addresses[2];
 const ow=createWalletClient({chain:anvil,account:owner,transport:http(rpc,{timeout:120000,retryCount:0})});
 const bw=createWalletClient({chain:anvil,account:broadcaster,transport:http(rpc,{timeout:120000,retryCount:0})});
 const {network,mint,gas}=officialNetwork();const factory=new BasicFactory(pc,ow,mint.factory,anvil,gas);
 console.log('Fork started. Creating official BasicAccount locally...');
 const create=await factory.cloneBlox({initialOwner:owner,broadcaster,recovery,timeLockPeriodSec:86400n},{from:owner,gas});const receipt=await pc.waitForTransactionReceipt({hash:create.hash});assert.equal(receipt.status,'success');const account=factory.cloneAddressFromReceipt(receipt);assert(account);await assertOwnedAccount(pc,account,owner);
 report.checks.push({name:'Official factory account creation and owner gate',status:'PASS',account,owner,broadcaster,recovery,localTransactionHash:create.hash,gasUsed:receipt.gasUsed.toString()});console.log('Official account created on fork:',account);
 const start=await pc.getBlock();
 const signer=new SecureOwnable(pc,ow,account,anvil);const submitter=new SecureOwnable(pc,bw,account,anvil);
 const definition=getOfficialAddress(network,'SecureOwnableDefinitions');const params=await updateRecoveryExecutionParams(pc,definition,addresses[3]);
 const metaParams=await signer.createMetaTxParams(account,SECURITY_FUNCTION_SELECTORS.UPDATE_RECOVERY_META_SELECTOR,TxAction.SIGN_META_REQUEST_AND_APPROVE,await metaTxDeadlineFor(pc,600n),parseGwei('100'),owner);
 const unsigned=await signer.generateUnsignedMetaTransactionForNew(broadcaster,account,0n,1000000n,OPERATION_TYPES.RECOVERY_UPDATE,SECURITY_FUNCTION_SELECTORS.UPDATE_RECOVERY_SELECTOR,params,metaParams);
 const signed=await new MetaTransactionSigner(pc,ow,account,anvil).signMetaTransactionWithWallet(unsigned);
 console.log('Testing owner-signs / broadcaster-submits recovery meta approval...');
 const result=await submitter.updateRecoveryRequestAndApprove(signed,{from:broadcaster,gas:3000000n});const update=await pc.waitForTransactionReceipt({hash:result.hash});assert.equal(update.status,'success');
 const recoveryName=basicAccountAbi.find(a=>a.type==='function'&&/^(getRecovery|recovery)$/.test(a.name));assert(recoveryName&&recoveryName.type==='function','Recovery getter missing.');
 const actual=await pc.readContract({address:account,abi:basicAccountAbi,functionName:recoveryName.name,account:owner}) as Address;assert.equal(actual.toLowerCase(),addresses[3].toLowerCase());const after=await pc.getBlock();
 assert(after.timestamp-start.timestamp<86400n);report.checks.push({name:'Separately signed meta approval executes without direct-approval delay',status:'PASS',newRecovery:actual,elapsedBlockSeconds:(after.timestamp-start.timestamp).toString(),localTransactionHash:result.hash});
 // A non-role local actor is denied by the real governed account, not a custom mock.
 const outsider=createWalletClient({chain:anvil,account:addresses[4],transport:http(rpc)});
 const denied=await outsider.writeContract({address:account,abi:basicAccountAbi,functionName:'executeRecoveryUpdate',args:[addresses[5]],gas:500000n});const deniedReceipt=await pc.waitForTransactionReceipt({hash:denied});assert.equal(deniedReceipt.status,'reverted');report.checks.push({name:'Account-layer unauthorized operation rejected',status:'PASS',localTransactionHash:denied});
 await forkSettlement(pc,ow,bw,addresses,account,rpc,report.checks);
 report.status='PASS';console.log('PASS: Official-account creation, immediate meta approval and account-layer rejection on LOCAL FORK. No public transaction sent.');
}catch(error){report.status='FAIL';report.error=error instanceof Error?(('shortMessage' in error?String(error.shortMessage):error.message).replace(/https?:\/\/\S+/g,'[rpc]')):'Unknown fork test failure';console.error(error);process.exitCode=1;}
finally{node.kill('SIGTERM');await writeFile('evidence/bloxchain-fork.json',JSON.stringify(report,null,2)+'\n');}
