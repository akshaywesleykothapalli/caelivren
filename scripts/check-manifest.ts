/** F2 read-only check: resolve caelivren-supplier.eth on Sepolia (block-pinned), fetch the manifest its
 *  com.caelivren.endpoint record names (SSRF rules; local mode needed while the record is a localhost URL),
 *  and compute the candidate universe against the P3 intent's immutable bounds. Sends no transaction.
 *  Needs the dev server on :3010 while the endpoint is local. Usage: npx tsx scripts/check-manifest.ts [out.json] */
import {readFile,writeFile} from 'node:fs/promises';
import {sepoliaClient} from '../src/adapters/bloxchain';
import {resolveProvider} from '../src/ens/resolve';
import {fetchManifest,localEndpointsAllowed,universeFor} from '../src/ens/manifest';
import {ENS_NAMES} from '../src/ens/config';
process.env.CAELIVREN_DB=':memory:';
const {getIntent}=await import('../src/server/intents');
const c=sepoliaClient();const s=ENS_NAMES[1];
const ens=await resolveProvider(c as never,s.name,{addr:s.addr,endpointRequired:true});
const out:Record<string,unknown>={chainId:11155111,mode:'read-only: ENS resolution on Sepolia + manifest fetch; no transaction sent',localMode:localEndpointsAllowed(),ens,checkedAt:new Date().toISOString()};
let status='FAIL';
if(ens.status==='OK'){
 const mf=await fetchManifest(ens.endpoint!,{local:localEndpointsAllowed(),expect:{name:s.name,supplier:s.addr,chainId:11155111}});out.manifest=mf;
 if(mf.status==='OK'){
  const intent=await getIntent(JSON.parse(await readFile('evidence/governed-swap.json','utf8')).intentId).catch(()=>null);
  if(intent){const u=universeFor(intent.hard,mf.manifest!);out.universeForP3Intent={intentId:intent.intentId,hardFees:intent.hard.fees,hardOutputs:intent.hard.outputs.map(o=>o.token),fees:u.fees,outputs:u.outputs.map(o=>o.token),excluded:u.excluded};}
  status='PASS';
 }
}
out.status=status;
await writeFile(process.argv[2]??'evidence/F2-live-manifest.json',JSON.stringify(out,(_k,v)=>typeof v==='bigint'?v.toString():v,2)+'\n');
console.log(status,ens.status,(out.manifest as {status?:string}|undefined)?.status);process.exit(status==='PASS'?0:1);
