import {encodeFunctionData,parseAbi,formatEther} from 'viem';
import {writeFile} from 'node:fs/promises';
import {officialNetwork,sepoliaClient} from '../src/adapters/bloxchain';
const owner='0x6A1eF9a9BEd3416FcECB75e0F7E6C210B2Ab493f' as const;
// Read-only estimate uses different public placeholder roles; never submits a transaction.
const broadcaster='0x0000000000000000000000000000000000000012' as const,recovery='0x0000000000000000000000000000000000000013' as const;
const {mint,gas:catalogGas}=officialNetwork();const c=sepoliaClient();const block=await c.getBlock();
const data=encodeFunctionData({abi:parseAbi(['function cloneBlox(address,address,address,uint256) returns(address)']),functionName:'cloneBlox',args:[owner,broadcaster,recovery,86400n]});
const [balance,fees]=await Promise.all([c.getBalance({address:owner}),c.estimateFeesPerGas()]);
const report:Record<string,unknown>={checkedAt:new Date().toISOString(),chainId:await c.getChainId(),owner,factory:mint.factory,blockNumber:block.number.toString(),blockGasLimit:block.gasLimit.toString(),catalogGas:catalogGas.toString(),balanceWei:balance.toString(),maxFeePerGas:fees.maxFeePerGas.toString(),scope:'Read-only gas estimate with placeholder broadcaster/recovery. Actual user-selected roles must be estimated again. No wallet or transaction submission.'};
try{const estimated=await c.estimateGas({account:owner,to:mint.factory,data,value:0n});report.estimatedGas=estimated.toString();report.bufferedGas=((estimated*110n+99n)/100n).toString();report.estimatedMaxFeeTestEth=formatEther(estimated*fees.maxFeePerGas);report.catalogMaxFeeTestEth=formatEther(catalogGas*fees.maxFeePerGas);report.status='ESTIMATED';}catch(e){report.status='FAILED';report.error=e instanceof Error&&'shortMessage' in e?String(e.shortMessage):'Estimate failed';}
await writeFile('evidence/creation-cost.json',JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify(report,null,2));
