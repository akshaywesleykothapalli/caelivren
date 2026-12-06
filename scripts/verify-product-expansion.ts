/** Read-only live verification of newly generalized supplier and bounded optimization features. */
import {inspectSupplier} from '../src/server/suppliers';
import {optimize} from '../src/server/optimization';
import {writeFile} from 'node:fs/promises';
const supplier=await inspectSupplier('caelivren-supplier.eth');
const optimization=await optimize({minimum:'0.0001',maximum:'0.0002',floor:'6'});
if(!optimization.rows.length||!optimization.complete)throw Error('Incomplete quote search');
const out={checkedAt:new Date().toISOString(),mode:'read-only live Sepolia',status:'PASS',supplier,optimization};
await writeFile('evidence/PRODUCT-EXPANSION-LIVE.json',JSON.stringify(out,null,2)+'\n');
console.log('PASS',supplier.name,optimization.block,optimization.rows.length,'sampled routes');
