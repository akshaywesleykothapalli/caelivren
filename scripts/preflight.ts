import { mkdir,writeFile } from 'node:fs/promises';
import { integrationPreflight } from '../src/adapters/bloxchain';
import { isAddress,type Address } from 'viem';
const a=process.env.BLOXCHAIN_ACCOUNT_ADDRESS;
const r=await integrationPreflight(a&&isAddress(a)?a as Address:undefined,process.env.SUPPLIER_ENS_NAME);
await mkdir('evidence',{recursive:true});await writeFile('evidence/integration-preflight.json',JSON.stringify(r,null,2)+'\n');
console.log(JSON.stringify(r,null,2));
