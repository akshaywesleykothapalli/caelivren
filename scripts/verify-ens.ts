// Live, read-only ENSv2 resolution check on Sepolia using the fail-closed adapter. Writes evidence/ensv2-resolution.json.
import {writeFile} from 'node:fs/promises';
import {createPublicClient,http} from 'viem';
import {sepolia} from 'viem/chains';
import {resolveProvider} from '../src/ens/resolve';
import {ENS_NAMES} from '../src/ens/config';
const c=createPublicClient({chain:sepolia,transport:http(process.env.SEPOLIA_RPC_URL||'https://ethereum-sepolia-rpc.publicnode.com')});
if(await c.getChainId()!==11155111)throw new Error('Not Sepolia');
const block=await c.getBlockNumber();
const [treasury,supplier]=ENS_NAMES;
const cases=[
 {case:'treasury resolves to governed account',name:treasury.name,expect:{addr:treasury.addr,endpointRequired:false},want:'OK'},
 {case:'supplier resolves with endpoint',name:supplier.name,expect:{addr:supplier.addr,endpointRequired:true},want:'OK'},
 {case:'unregistered name fails closed',name:'caelivren-unregistered-check.eth',expect:{addr:supplier.addr,endpointRequired:true},want:'NOT_FOUND'},
 {case:'wrong expected identity fails closed',name:treasury.name,expect:{addr:supplier.addr,endpointRequired:false},want:'ADDRESS_MISMATCH'},
 {case:'name without endpoint record fails closed when endpoint required',name:treasury.name,expect:{addr:treasury.addr,endpointRequired:true},want:'ENDPOINT_MISSING'},
] as const;
const results=[];for(const k of cases){const r=await resolveProvider(c as never,k.name,k.expect,block);results.push({...k,got:r.status,pass:r.status===k.want,resolution:r});}
const out={checkedAt:new Date().toISOString(),chainId:11155111,block:block.toString(),adapter:'src/ens/resolve.ts',viaUniversalResolver:'0xeEeEEEeE14D718C2B47D9923Deab1335E144EeEe (ENSv2 proxy)',results,status:results.every(r=>r.pass)?'PASS':'FAIL'};
await writeFile(process.argv[2]??'evidence/ensv2-resolution.json',JSON.stringify(out,(_k,v)=>typeof v==='bigint'?v.toString():v,2)+'\n');
for(const r of results)console.log(r.pass?'PASS':'FAIL',r.case,'->',r.got,r.resolution.detail??'');console.log(out.status,'block',out.block);
