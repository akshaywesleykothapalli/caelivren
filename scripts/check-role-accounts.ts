import {writeFile} from 'node:fs/promises';
import {encodeFunctionData,parseAbi,formatEther,getAddress} from 'viem';
import {officialNetwork,sepoliaClient} from '../src/adapters/bloxchain';
const roles={owner:'0x6A1eF9a9BEd3416FcECB75e0F7E6C210B2Ab493f',broadcaster:'0x6E99Df9334aeA3988403Ee53abB2327741652dE6',recovery:'0x1Aa33f84062d115c710bF9423fe82EbC43328752'} as const;
const c=sepoliaClient();const {mint}=officialNetwork();const block=await c.getBlockNumber();
const out:any={checkedAt:new Date().toISOString(),chainId:await c.getChainId(),blockNumber:block.toString(),roles:{}};
for(const [k,a] of Object.entries(roles)){const addr=getAddress(a);const [b,n,code]=await Promise.all([c.getBalance({address:addr}),c.getTransactionCount({address:addr}),c.getCode({address:addr})]);out.roles[k]={address:addr,checksumMatchesInput:addr===a,testEth:formatEther(b),nonce:n,pendingNonce:await c.getTransactionCount({address:addr,blockTag:'pending'}),hasCode:!!code&&code!=='0x'};}
const data=encodeFunctionData({abi:parseAbi(['function cloneBlox(address,address,address,uint256) returns(address)']),functionName:'cloneBlox',args:[roles.owner,roles.broadcaster,roles.recovery,86400n]});
try{out.estimateGas=(await c.estimateGas({account:roles.owner,to:mint.factory,data,value:0n})).toString();}catch(e:any){out.estimateError=e.shortMessage??String(e).slice(0,200);}
try{const r=await c.call({account:roles.owner,to:mint.factory,data,gas:100000000n});out.callResult=r.data;}catch(e:any){out.callError=(e.shortMessage??String(e)).slice(0,300);}
out.scope='Public reads and eth_call/estimateGas only. No wallet request or transaction sent.';await writeFile('evidence/role-accounts.json',JSON.stringify(out,null,2)+'\n');console.log(JSON.stringify(out,null,2));
