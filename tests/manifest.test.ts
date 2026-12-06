import {afterAll,beforeAll,describe,expect,it} from 'vitest';
import http from 'node:http';
import type {AddressInfo} from 'node:net';
import {checkManifestUrl,classifyIp,fetchManifest,localEndpointsAllowed,universeFor,MANIFEST_SCHEMA,type SupplierManifest} from '../src/ens/manifest';

const SUPPLIER='0x5988851532b4f80751A94E39C7B48814e7bC25B2' as const;
const USDC='0x1c7D4B196Cb0C7B01d743Fbc6116a902379C7238' as const;
const OTHER='0x0000000000000000000000000000000000000001' as const;
const NAME='caelivren-supplier.eth';
const expect_={name:NAME,supplier:SUPPLIER,chainId:11155111};
const base={schema:MANIFEST_SCHEMA as typeof MANIFEST_SCHEMA,name:NAME,supplier:SUPPLIER,chainId:11155111,acceptedOutputTokens:[USDC]};

let server:http.Server;let origin='';
const routes:Record<string,(res:http.ServerResponse)=>void>={
 '/a':r=>json(r,{...base,acceptedFeeTiers:[3000]}),
 '/b':r=>json(r,{...base,acceptedFeeTiers:[500,3000]}),
 '/redirect':r=>{r.writeHead(302,{location:'http://169.254.169.254/'});r.end();},
 '/big':r=>{r.writeHead(200,{'content-type':'application/json'});r.end(JSON.stringify({...base,note:'x'.repeat(70*1024)}));},
 '/slow':()=>{/* never answers */},
 '/html':r=>{r.writeHead(200,{'content-type':'text/html'});r.end('<html>');},
 '/extra':r=>json(r,{...base,authority:'0x00'}),
 '/wrong-supplier':r=>json(r,{...base,supplier:OTHER}),
 '/wrong-chain':r=>json(r,{...base,chainId:1}),
 '/bad-fee':r=>json(r,{...base,acceptedFeeTiers:[123]}),
 '/500':r=>{r.writeHead(500);r.end();},
};
function json(r:http.ServerResponse,b:unknown){r.writeHead(200,{'content-type':'application/json'});r.end(JSON.stringify(b));}
beforeAll(async()=>{server=http.createServer((q,r)=>(routes[q.url??'']??(x=>{x.writeHead(404);x.end();}))(r));await new Promise<void>(ok=>server.listen(0,'127.0.0.1',ok));origin=`http://127.0.0.1:${(server.address() as AddressInfo).port}`;});
afterAll(()=>{server.closeAllConnections();server.close();});
const get=(p:string,o:Partial<Parameters<typeof fetchManifest>[1]>={})=>fetchManifest(origin+p,{local:true,expect:expect_,...o});

describe('address classification',()=>{
 it.each([['8.8.8.8','public'],['127.0.0.1','loopback'],['::1','loopback'],['10.1.2.3','blocked'],['172.16.0.1','blocked'],['192.168.1.1','blocked'],['169.254.169.254','blocked'],['100.64.0.1','blocked'],['0.0.0.0','blocked'],['::ffff:10.0.0.1','blocked'],['::ffff:127.0.0.1','loopback'],['fd00::1','blocked'],['fe80::1','blocked'],['2606:4700::1111','public'],['not-an-ip','blocked'],['::10.0.0.1','blocked'],['::ffff:a00:1','blocked'],['::ffff:808:808','public'],['3fff::1','blocked'],['5f00::1','blocked'],['fe80::1%en0','blocked']])('%s → %s',(ip,c)=>{expect(classifyIp(ip)).toBe(c);});
});

describe('URL rules',()=>{
 it('allows https public names and loopback http only in local mode',()=>{
  expect(checkManifestUrl('https://supplier.example/m',false)).toBeNull();
  expect(checkManifestUrl('http://127.0.0.1:3010/api/supplier/manifest',true)).toBeNull();
  expect(checkManifestUrl('http://127.0.0.1:3010/api/supplier/manifest',false)).toMatch(/local mode/);
  expect(checkManifestUrl('https://localhost/m',false)).toMatch(/local mode/);
  expect(checkManifestUrl('http://supplier.example/m',true)).toMatch(/protocol/);
  expect(checkManifestUrl('https://u:p@supplier.example/m',false)).toMatch(/credentials/);
  expect(checkManifestUrl('file:///etc/passwd',true)).toMatch(/protocol/);
 });
 it('local mode follows CAELIVREN_LOCAL_ENDPOINTS, off in production by default',()=>{
  expect(localEndpointsAllowed({NODE_ENV:'production'} as never)).toBe(false);
  expect(localEndpointsAllowed({NODE_ENV:'production',CAELIVREN_LOCAL_ENDPOINTS:'1'} as never)).toBe(true);
  expect(localEndpointsAllowed({NODE_ENV:'development',CAELIVREN_LOCAL_ENDPOINTS:'0'} as never)).toBe(false);
  expect(localEndpointsAllowed({NODE_ENV:'development'} as never)).toBe(true);
 });
});

describe('fetchManifest fails closed',()=>{
 it('accepts a valid manifest and records a digest',async()=>{const r=await get('/a');expect(r.status).toBe('OK');expect(r.manifest?.acceptedFeeTiers).toEqual([3000]);expect(r.digest).toMatch(/^0x[0-9a-f]{64}$/);});
 it('blocks loopback outside local mode',async()=>{expect((await get('/a',{local:false})).status).toBe('ENDPOINT_BLOCKED');});
 it('blocks names that resolve to private addresses (checked before connecting)',async()=>{
  const r=await fetchManifest('https://supplier.example/m',{local:false,expect:expect_,resolve:async()=>[{address:'10.0.0.5',family:4}]});expect(r.status).toBe('ENDPOINT_BLOCKED');
  const r2=await fetchManifest('https://supplier.example/m',{local:false,expect:expect_,resolve:async()=>[{address:'93.184.216.34',family:4},{address:'169.254.169.254',family:4}]});expect(r2.status).toBe('ENDPOINT_BLOCKED');
 });
 it('pins the connection to the checked address (no second DNS lookup)',async()=>{
  const port=new URL(origin).port;let calls=0;
  const r=await fetchManifest(`http://localhost:${port}/a`,{local:true,expect:expect_,resolve:async()=>{calls++;return [{address:'127.0.0.1',family:4}];}});
  expect(r.status).toBe('OK');expect(calls).toBe(1);
 });
 it('does not follow redirects',async()=>{expect((await get('/redirect')).status).toBe('REDIRECT');});
 it('caps size',async()=>{expect((await get('/big')).status).toBe('TOO_LARGE');});
 it('includes stalled DNS in the timeout',async()=>{
  const r=await fetchManifest('https://supplier.example/m',{local:false,expect:expect_,timeoutMs:20,resolve:()=>new Promise(()=>{})});
  expect(r.status).toBe('TIMEOUT');
 });
 it('times out',async()=>{const r=await get('/slow',{timeoutMs:200});expect(r.status).toBe('TIMEOUT');});
 it('requires JSON',async()=>{expect((await get('/html')).status).toBe('NOT_JSON');});
 it('rejects non-200',async()=>{expect((await get('/500')).status).toBe('BAD_STATUS');});
 it('rejects unknown fields, bad fee tiers and wrong chain',async()=>{
  for(const p of ['/extra','/bad-fee','/wrong-chain'])expect((await get(p)).status).toBe('SCHEMA_INVALID');
 });
 it('rejects a manifest for another supplier or name',async()=>{
  expect((await get('/wrong-supplier')).status).toBe('IDENTITY_MISMATCH');
  expect((await get('/a',{expect:{...expect_,name:'other.eth'}})).status).toBe('IDENTITY_MISMATCH');
 });
 it('reports a refused connection as FETCH_FAILED',async()=>{expect((await fetchManifest('http://127.0.0.1:1/m',{local:true,expect:expect_})).status).toBe('FETCH_FAILED');});
});

describe('universe = hard bounds ∩ manifest',()=>{
 const hard={outputs:[{token:USDC,minAmount:6000000n}],fees:[500,3000]};
 it('changing the endpoint changes the candidate universe without code edits',async()=>{
  const a=await get('/a'),b=await get('/b');
  expect(universeFor(hard,a.manifest!).fees).toEqual([3000]);
  expect(universeFor(hard,b.manifest!).fees).toEqual([500,3000]);
  expect(a.digest).not.toBe(b.digest);
 });
 it('never widens the hard bounds',()=>{
  const m:SupplierManifest={...base,acceptedOutputTokens:[USDC,OTHER],acceptedFeeTiers:[100,500,3000,10000]};
  const u=universeFor(hard,m);expect(u.fees).toEqual([500,3000]);expect(u.outputs.map(o=>o.token)).toEqual([USDC]);
 });
 it('reports what the supplier excluded',()=>{
  const u=universeFor(hard,{...base,acceptedOutputTokens:[OTHER],acceptedFeeTiers:[500]});
  expect(u.outputs).toEqual([]);expect(u.excluded).toEqual([`output ${USDC} not accepted by supplier`,'fee 3000 not accepted by supplier']);
 });
});
