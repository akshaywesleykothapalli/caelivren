import {foundryBinary} from './foundry-bin.mjs';
import {spawn} from 'node:child_process';
import {readFile,writeFile} from 'node:fs/promises';
import assert from 'node:assert/strict';
import {createPublicClient,createWalletClient,http,type Abi,type Address,type Hex} from 'viem';
import {anvil} from 'viem/chains';
import {createFixture} from '../src/protocol/fixtures';
import {hashHard,hashPlan,hashQuote,hashDelta,labelHash} from '../src/protocol/hashes';
import {wire} from '../src/protocol/view';
import type {Candidate,ConsentDelta} from '../src/protocol/types';
const port=8547;const processNode=spawn(foundryBinary('anvil'),['--port',String(port),'--silent'],{stdio:'ignore'});
const publicClient=createPublicClient({chain:anvil,transport:http(`http://127.0.0.1:${port}`,{timeout:1000,retryCount:0})});
try{
 let ready=false;for(let i=0;i<40;i++){try{await publicClient.getChainId();ready=true;break;}catch{await new Promise(r=>setTimeout(r,200));}}assert(ready,'Local Anvil did not start.');
 const baseWallet=createWalletClient({chain:anvil,transport:http(`http://127.0.0.1:${port}`)});const addresses=await baseWallet.getAddresses();const wallet=createWalletClient({chain:anvil,account:addresses[0],transport:http(`http://127.0.0.1:${port}`)});
 async function artifact(file:string,name:string){return JSON.parse(await readFile(`out/${file}/${name}.json`,'utf8')) as {abi:Abi;bytecode:{object:Hex}};}
 async function deploy(file:string,name:string,args:unknown[]=[]){const a=await artifact(file,name);const h=await wallet.deployContract({abi:a.abi,bytecode:a.bytecode.object,args});const receipt=await publicClient.waitForTransactionReceipt({hash:h});assert(receipt.contractAddress);return {address:receipt.contractAddress,abi:a.abi};}
 const registry=await deploy('PolicyRegistry.sol','PolicyRegistry');const factory=await deploy('Mocks.sol','MockFactory');const router=await deploy('Mocks.sol','MockRouter');const executor=await deploy('ConsentExecutor.sol','ConsentExecutor',[registry.address,factory.address,router.address]);
 const f=createFixture(1900000000n) as ReturnType<typeof createFixture>&{rawCandidates:Candidate[]};const vectors=[];
 const contractHard=await publicClient.readContract({...executor,functionName:'hashHard',args:[f.hard]});assert.equal(contractHard,hashHard(f.hard));
 for(const c of f.rawCandidates.slice(0,5)){
  const planHash=hashPlan(c.plan,31337,executor.address);const delta:ConsentDelta={planHash,policyId:labelHash('test policy'),policyVersion:1n,authority:addresses[1],kind:1,asset:f.hard.tokenIn,oldValue:100n,newValue:c.plan.amountIn,nonce:BigInt(c.id.charCodeAt(0)),validAfter:1900000000n,validUntil:c.plan.deadline};
  const onchainPlan=await publicClient.readContract({...executor,functionName:'hashPlan',args:[c.plan]});const onchainQuote=await publicClient.readContract({...executor,functionName:'hashQuote',args:[c.quote]});const onchainDelta=await publicClient.readContract({...executor,functionName:'hashDelta',args:[delta]});
  assert.equal(onchainPlan,planHash);assert.equal(onchainQuote,hashQuote(c.quote));assert.equal(onchainDelta,hashDelta(delta,31337,executor.address));vectors.push({id:c.id,plan:c.plan,quote:c.quote,delta,hashes:{hard:contractHard,plan:planHash,quote:onchainQuote,delta:onchainDelta}});
 }
 const report={mode:'local-anvil',chainId:31337,checkedAt:new Date().toISOString(),compiler:'solc-js 0.8.39 via Foundry',executor:executor.address,vectors,assertionsPassed:16,scope:'Hash parity only. Local mocks; no public Bloxchain or Uniswap integration claim.'};await writeFile('evidence/eip712-vectors.json',JSON.stringify(wire(report),null,2)+'\n');console.log('PASS: 16 TypeScript/Solidity hash parity assertions across 5 exact plans. Local Anvil only.');
}finally{processNode.kill('SIGTERM');}
