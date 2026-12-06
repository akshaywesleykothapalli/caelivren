/** Read-only lookup of factory creations by the known separate test owner, since the original creation. */
import {sepoliaClient,officialNetwork} from '../src/adapters/bloxchain';
import {PUBLIC_SETUP} from '../src/setup/public-config';
import {getAddress,padHex,toHex,type Hex} from 'viem';
import {writeFile} from 'node:fs/promises';
const c=sepoliaClient(),{mint}=officialNetwork(),head=await c.getBlockNumber(),from=12275093n,topic='0xb7b3a25de89674c4352f4173e16281e527eb1b72b544a2056c925b7bf65b805b';
const accounts=[];
for(let i=from;i<=head;i+=1000n){const end=i+999n>head?head:i+999n;const rows=await c.request({method:'eth_getLogs',params:[{address:mint.factory,fromBlock:toHex(i),toBlock:toHex(end),topics:[topic,null,null,padHex(PUBLIC_SETUP.owner,{size:32})]}]});for(const l of rows)if(!l.removed&&l.topics[2])accounts.push({account:getAddress('0x'+l.topics[2].slice(-40)),transactionHash:l.transactionHash,blockNumber:String(BigInt(l.blockNumber!))});}
const report={from:from.toString(),to:head.toString(),owner:PUBLIC_SETUP.owner,accounts,note:'Known separate test owner only, not other owners or earlier blocks.'};
await writeFile('evidence/TEST-TREASURY-DISCOVERY.json',JSON.stringify(report,null,2)+'\n');console.log(report);
