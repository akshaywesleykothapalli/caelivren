/** Read-only ENSIP-26 planning/finality verification. Never signs or sends. */
import {writeFile} from 'node:fs/promises';
import {decodeFunctionData,encodeFunctionData,parseAbi,toHex,type Hex} from 'viem';
import {sepoliaClient} from '../src/adapters/bloxchain';
import {ENS_NAMES,ENDPOINT_KEY} from '../src/ens/config';
import {PUBLIC_SETUP} from '../src/setup/public-config';
import {resolveProvider} from '../src/ens/resolve';
const records={
 'agent-context':'Caelivren is a read-only AI supplier-payment planner on Ethereum Sepolia. Resolves ENS supplier terms, compares Uniswap V3 quotes and evaluates governed consent. No wallet signing or transaction submission. Discover the web interface via agent-endpoint[web].',
 'agent-endpoint[web]':'https://caelivren-supplier.pages.dev/'
} as const;
const [mode,hash]=process.argv.slice(2);
if(!['prepare','verify'].includes(mode))throw Error('Usage: tsx scripts/verify-ens-agent.ts prepare | verify [transaction hash]');
const c=sepoliaClient();if(await c.getChainId()!==11155111)throw Error('Wrong chain');
const block=await c.getBlock({blockTag:mode==='verify'?'finalized':'latest'});
const [treasury,supplier]=await Promise.all(ENS_NAMES.map(n=>resolveProvider(c,n.name,{addr:n.addr,endpointRequired:n.endpointRequired},block.number)));
if(treasury.status!=='OK'||!treasury.resolver||supplier.status!=='OK'||supplier.endpoint!=='https://caelivren-supplier.pages.dev/manifest.json'||treasury.blockHash!==block.hash||supplier.blockHash!==block.hash)throw Error('Existing ENS identity or supplier manifest record mismatch');
const current=Object.fromEntries(await Promise.all(Object.keys(records).map(async key=>[key,await c.getEnsText({name:treasury.name,key,blockNumber:block.number})])));
const abi=parseAbi(['function setText(bytes name,string key,string value)','function multicall(bytes[] data) returns (bytes[])']);
const dns=toHex(Uint8Array.from([...treasury.name.split('.').flatMap(label=>[label.length,...new TextEncoder().encode(label)]),0]));
const calls=Object.entries(records).map(([key,value])=>encodeFunctionData({abi,functionName:'setText',args:[dns,key,value]}));
const out:Record<string,unknown>={mode,chainId:11155111,block:block.number.toString(),blockHash:block.hash,name:treasury.name,owner:PUBLIC_SETUP.owner,governedAccount:treasury.addr,resolver:treasury.resolver,supplier:{name:supplier.name,address:supplier.addr,key:ENDPOINT_KEY,endpoint:supplier.endpoint},records,current};
if(mode==='prepare'){
 for(const [key,value] of Object.entries(records)){if(current[key]&&current[key]!==value)throw Error('Existing different agent record; review before replacing');}
 const data=encodeFunctionData({abi,functionName:'multicall',args:[calls]});
 const req={account:PUBLIC_SETUP.owner,to:treasury.resolver,data,value:0n};
 try{await c.call({...req,blockNumber:block.number});const gas=await c.estimateGas(req);out.transaction={from:req.account,to:req.to,value:'0',data,estimatedGas:gas.toString(),simulation:'PASS'};}catch(e){
  const singles=[];for(const call of calls){const t={...req,data:call};await c.call({...t,blockNumber:block.number});singles.push({from:t.account,to:t.to,value:'0',data:call,estimatedGas:(await c.estimateGas(t)).toString(),simulation:'PASS'});}
  out.transactions=singles;out.note='Batch multicall simulation unsupported; review each single call, or use official ENS app preview.';
 }
 out.status='READY_FOR_WALLET_REVIEW';
}else{
 if(hash){
  if(!/^0x[0-9a-fA-F]{64}$/.test(hash))throw Error('Invalid transaction hash');
  const [receipt,tx]=await Promise.all([c.getTransactionReceipt({hash:hash as Hex}),c.getTransaction({hash:hash as Hex})]);
  if(receipt.status!=='success'||receipt.blockHash!==(await c.getBlock({blockNumber:receipt.blockNumber})).hash||tx.from.toLowerCase()!==PUBLIC_SETUP.owner.toLowerCase()||tx.to?.toLowerCase()!==treasury.resolver.toLowerCase()||tx.value!==0n)throw Error('Canonical receipt, owner, resolver or value mismatch');
  if(receipt.blockNumber>block.number){console.log('MINED; waiting for finality: receipt block '+receipt.blockNumber+', finalized '+block.number);process.exit(2);}
  const decoded=decodeFunctionData({abi,data:tx.input});
  if(decoded.functionName!=='multicall'||decoded.args[0].length!==calls.length||!calls.every(call=>decoded.args[0].includes(call)))throw Error('Unexpected calldata: expected exactly two prepared text record updates');
  out.receipt={hash,block:receipt.blockNumber.toString(),blockHash:receipt.blockHash,from:tx.from,to:tx.to,status:receipt.status,exactCalldata:true};
 }
 const pass=Object.entries(records).every(([key,value])=>current[key]===value);out.status=pass?'PASS':'PENDING';if(!pass)process.exitCode=1;
}
await writeFile(mode==='prepare'?'evidence/ENS-AGENT-PREPARE.json':'evidence/ENS-AGENT-VERIFY.json',JSON.stringify(out,null,2)+'\n');console.log(JSON.stringify(out,null,2));
