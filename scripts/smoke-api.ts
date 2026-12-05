import assert from 'node:assert/strict';
import {writeFile} from 'node:fs/promises';
import {decodeFunctionData,type Hex} from 'viem';
import {basicFactoryAbi} from '@bloxchain/sdk/abi';
const base='http://127.0.0.1:3010';const outcomes:{check:string;result:string}[]=[];
async function check(path:string,status:number,init?:RequestInit){const r=await fetch(base+path,init);assert.equal(r.status,status,path);outcomes.push({check:path+' -> '+status,result:'PASS'});return r;}
await check('/',200);
const fixture=await (await check('/api/fixtures',200)).json();assert.equal(fixture.mode,'fixture');assert.equal(fixture.candidates.length,6);assert.equal(fixture.candidates.filter((p:{paretoStatus:string})=>p.paretoStatus==='NONDOMINATED').length,2);outcomes.push({check:'Fixture candidate/frontier counts',result:'PASS'});
await check('/api/preflight?account=not-an-address',400);
await check('/api/account-receipt?hash=invalid',400);
await check('/api/account-request',403,{method:'POST',headers:{'Content-Type':'application/json','Origin':'https://wrong-origin.invalid'},body:'{}'});
await check('/api/account-request',400,{method:'POST',headers:{'Content-Type':'application/json','Origin':base},body:'{}'});
const owner='0x0000000000000000000000000000000000000001';const broadcaster='0x0000000000000000000000000000000000000002';const recovery='0x0000000000000000000000000000000000000003';
for(const role of ['owner','broadcaster','recovery']){const body={owner,broadcaster,recovery,[role]:'0x000000000000000000000000000000000000dEaD'};const denied=await (await check('/api/account-request',400,{method:'POST',headers:{'Content-Type':'application/json','Origin':base},body:JSON.stringify(body)})).json();assert.match(denied.error,/protected/);}
const request=await (await check('/api/account-request',200,{method:'POST',headers:{'Content-Type':'application/json','Origin':base},body:JSON.stringify({owner,broadcaster,recovery})})).json();const decoded=decodeFunctionData({abi:basicFactoryAbi,data:request.data as Hex});assert.equal(decoded.functionName,'cloneBlox');assert.equal(request.chainId,11155111);assert.equal(request.from,owner);assert.equal(request.value,'0x0');outcomes.push({check:'Official unsigned mint call prepared; no transaction sent',result:'PASS'});
await writeFile('evidence/api-smoke.json',JSON.stringify({checkedAt:new Date().toISOString(),outcomes,scope:'Local API responses and unsigned call preparation only. No account created or external transaction sent.'},null,2)+'\n');console.log('PASS:',outcomes.length,'API smoke assertions. No transaction sent.');
