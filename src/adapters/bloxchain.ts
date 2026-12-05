import {assertSeparateTestRoles} from '../wallet/testnet';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { assertNetworkIsOfficial, basicFactorySendGasLimit, getOfficialBasicMint, getOfficialAddress, inspectAccount, resolveOfficialNetwork } from '@bloxchain/sdk';
import { basicFactoryAbi } from '@bloxchain/sdk/abi';
import { createPublicClient, encodeFunctionData, fallback, getAddress, http, keccak256, parseAbi, type Address } from 'viem';
import { sepolia } from 'viem/chains';
const packageJson=(name:string)=>JSON.parse(readFileSync(resolve(process.cwd(),'node_modules',name,'package.json'),'utf8'));
export function officialNetwork(){const catalog=JSON.parse(readFileSync(resolve(process.cwd(),'node_modules/@bloxchain/contracts/official-deployed-addresses.json'),'utf8'));const network=resolveOfficialNetwork(catalog,11155111);assertNetworkIsOfficial(network);return {catalog,network,mint:getOfficialBasicMint(network),gas:basicFactorySendGasLimit(network)};}
export const uniswap={factory:getAddress('0x0227628f3f023bb0b980b67d528571c95c6dac1c'),quoter:getAddress('0xed1f6473345f45b75f8179591dd5ba1888cf2fb3'),router:getAddress('0x3bfa4769fb09eefc5a80d6e87c3b9c650f7ae48e'),positionManager:getAddress('0x1238536071e1c677a632429e3655c799b22cda52')};

function stripMetadata(code:string){const hex=code.startsWith('0x')?code.slice(2):code;const bytes=Number.parseInt(hex.slice(-4),16);return Number.isFinite(bytes)&&(bytes+2)*2<hex.length?hex.slice(0,-(bytes+2)*2):hex;}
export function accountRuntimeMatches(actual:string){
 const {network}=officialNetwork();const artifact=JSON.parse(readFileSync(resolve(process.cwd(),'node_modules/@bloxchain/contracts/artifacts/BasicAccount.json'),'utf8'));
 let expected:string=artifact.deployedBytecode;
 for(const file of Object.values(artifact.deployedLinkReferences) as Record<string,{start:number;length:number}[]>[]){for(const [name,refs] of Object.entries(file)){const address=getOfficialAddress(network,name).slice(2).toLowerCase();for(const ref of refs){const start=2+ref.start*2;expected=expected.slice(0,start)+address+expected.slice(start+ref.length*2);}}}
 return stripMetadata(expected).toLowerCase()===stripMetadata(actual).toLowerCase();
}

export function sepoliaClient(){return createPublicClient({chain:sepolia,ccipRead:false,transport:process.env.SEPOLIA_RPC_URL?http(process.env.SEPOLIA_RPC_URL,{timeout:8000,retryCount:0}):fallback([http('https://ethereum-sepolia-rpc.publicnode.com',{timeout:8000,retryCount:2}),http('https://rpc.sepolia.org',{timeout:8000,retryCount:0})],{retryCount:0}) /* publicnode is intermittently unavailable; rpc.sepolia.org has returned 404 */});}
export async function integrationPreflight(account?:Address,ensName?:string){
 const {catalog,network,mint,gas}=officialNetwork();const client=sepoliaClient();
 const versions=Object.fromEntries(['@bloxchain/sdk','@bloxchain/contracts','viem','next','solc'].map(n=>[n,packageJson(n).version]));
 const report={mode:'live' as const,checkedAt:new Date().toISOString(),chainId:11155111,versions,catalogId:catalog.catalog.id,catalogUpdated:catalog.updated,mintGasLimit:gas.toString(),factory:mint.factory,implementation:mint.implementation,rpcReachable:false,checks:[] as {name:string;address?:string;status:'PASS'|'FAIL'|'PENDING';detail:string;codeHash?:string}[],blockNumber:null as string|null,blockHash:null as string|null,account:null as unknown,ens:null as unknown,gates:{bloxchain:'PENDING',ens:'PENDING',uniswap:'PENDING'},timing:{directApprovalMinimumSeconds:86400,metaApproval:'Separate signer/broadcaster path passed local Sepolia-fork settlement testing; project-controlled public deployment remains pending.'}};
 try {
  if(await client.getChainId()!==11155111)throw new Error('WRONG_CHAIN');
  const block=await client.getBlock();report.rpcReachable=true;report.blockNumber=block.number.toString();report.blockHash=block.hash;
  const targets={BloxchainFactory:mint.factory,BloxchainImplementation:mint.implementation,UniswapFactory:uniswap.factory,UniswapQuoter:uniswap.quoter,UniswapRouter:uniswap.router,UniswapPositionManager:uniswap.positionManager};
  report.checks=await Promise.all(Object.entries(targets).map(async([name,address])=>{try{const code=await client.getCode({address,blockNumber:block.number});return {name,address,status:code&&code!=='0x'?'PASS' as const:'FAIL' as const,detail:code&&code!=='0x'?`${(code.length-2)/2} bytes; deployment identity still requires source/artifact comparison.`:'No bytecode returned.',...(code&&code!=='0x'?{codeHash:keccak256(code)}:{})};}catch{return {name,address,status:'FAIL' as const,detail:'RPC code read failed.'};}}));
  const runtimeCode=await client.getCode({address:mint.implementation,blockNumber:block.number});report.checks.push({name:'Linked account runtime versus installed artifact',status:runtimeCode&&accountRuntimeMatches(runtimeCode)?'PASS':'FAIL',detail:'Links official libraries and compares full executable runtime, excluding compiler CBOR metadata; account template storage/roles still require separate checks.'});
  try {const pin=await client.readContract({address:mint.factory,abi:parseAbi(['function implementation() view returns(address)']),functionName:'implementation',blockNumber:block.number});report.checks.push({name:'Factory implementation pin',status:pin.toLowerCase()===mint.implementation.toLowerCase()?'PASS':'FAIL',detail:pin});}catch{report.checks.push({name:'Factory implementation pin',status:'FAIL',detail:'Unable to read implementation.'});}
  if(account){report.account=await inspectAccount(client,account);report.checks.push({name:'Account factory lineage',address:account,status:await client.readContract({address:mint.factory,abi:parseAbi(['function isClone(address) view returns(bool)']),functionName:'isClone',args:[account]})?'PASS':'FAIL',detail:'Only official-factory lineage; roles, permissions and real allowed/rejected operations still required.'});}
  if(ensName){const normalized=ensName.toLowerCase();const [address,endpoint]=await Promise.all([client.getEnsAddress({name:normalized,blockNumber:block.number}),client.getEnsText({name:normalized,key:'com.caelivren.endpoint',blockNumber:block.number})]);report.ens={name:normalized,address,endpoint,sourceBlock:report.blockNumber,status:address?'RESOLVES':'NOT_FOUND'};}
 }catch{report.checks.push({name:'Live Sepolia connection',status:'FAIL',detail:'Cannot complete RPC read. No fixture data has been substituted.'});}
 if(!account)report.checks.push({name:'Governed account',status:'PENDING',detail:'Connect an owner wallet, create or enter the actual governed account, then prove allowed/rejected operations.'});
 if(!ensName)report.checks.push({name:'ENSv2 registered name',status:'PENDING',detail:'Enter a registered Sepolia name; no name was registered by the app.'});
 report.checks.push({name:'Genuine pool quote and swap',status:'PENDING',detail:'Requires funded wallet, test-token liquidity and an actual governed settlement receipt.'});
 return report;
}
export async function prepareAccountRequest(owner:Address,broadcaster:Address,recovery:Address){
 assertSeparateTestRoles(owner,broadcaster,recovery);
 const {mint,gas,catalog}=officialNetwork();
 const client=sepoliaClient();if(await client.getChainId()!==11155111)throw new Error('RPC chain mismatch.');const code=await client.getCode({address:mint.implementation});if(!code||!accountRuntimeMatches(code))throw new Error('The live account runtime does not match the linked installed artifact. Account creation is blocked pending verification.');
 return {mode:'live',chainId:11155111,from:owner,to:mint.factory,value:'0x0',gas:'0x'+gas.toString(16),data:encodeFunctionData({abi:basicFactoryAbi,functionName:'cloneBlox',args:[owner,broadcaster,recovery,86400n]}),catalogId:catalog.catalog.id,notice:'Creates an official Sepolia BasicAccount. Direct approvals have a one-day floor. Creating an account does not configure settlement permissions or pass the sponsor gate.'};
}
