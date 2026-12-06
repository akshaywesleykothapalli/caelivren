import {describe,expect,it} from 'vitest';
import type {Address} from 'viem';
import {resolveProvider,assertStillCurrent,checkEndpoint,type EnsReader} from '../src/ens/resolve';
const SUP='0x5988851532b4f80751A94E39C7B48814e7bC25B2' as Address;const OTHER='0x1111111111111111111111111111111111111111' as Address;
const EP='http://127.0.0.1:3010/api/supplier/manifest';
function reader(records:Record<string,{addr:Address|null;endpoint:string|null}>,block=100n,fail=false):EnsReader&{set:(n:string,v:{addr:Address|null;endpoint:string|null})=>void;bump:()=>void}{
 let b=block;const recs={...records};
 return {set:(n,v)=>{recs[n]=v;},bump:()=>{b+=1n;},
  getBlock:async a=>({number:a?.blockNumber??b,hash:'0x'+'ab'.repeat(32) as `0x${string}`}),
  getEnsAddress:async({name})=>{if(fail)throw new Error('rpc down');return recs[name]?.addr??null;},
  getEnsText:async({name})=>recs[name]?.endpoint??null,
  getEnsResolver:async()=>'0x8163665CF1226F43846001b3a7C35988750901Ce'};
}
const expectSup={addr:SUP,endpointRequired:true};
describe('ENSv2 provider resolution (fail closed)',()=>{
 it('OK when addr and endpoint match, with source block recorded',async()=>{const r=await resolveProvider(reader({'caelivren-supplier.eth':{addr:SUP,endpoint:EP}}),'caelivren-supplier.eth',expectSup);expect(r.status).toBe('OK');expect(r.block).toBe('100');expect(r.endpoint).toBe(EP);});
 it('NOT_FOUND for an unregistered name; never falls back to config',async()=>{const r=await resolveProvider(reader({}),'caelivren-nobody.eth',expectSup);expect(r.status).toBe('NOT_FOUND');expect(r.addr).toBeNull();});
 it('ADDRESS_MISMATCH when the name points elsewhere',async()=>{expect((await resolveProvider(reader({'caelivren-supplier.eth':{addr:OTHER,endpoint:EP}}),'caelivren-supplier.eth',expectSup)).status).toBe('ADDRESS_MISMATCH');});
 it('ENDPOINT_MISSING when the text record is absent',async()=>{expect((await resolveProvider(reader({'caelivren-supplier.eth':{addr:SUP,endpoint:null}}),'caelivren-supplier.eth',expectSup)).status).toBe('ENDPOINT_MISSING');});
 it('ENDPOINT_MALFORMED for non-URL, non-local http, javascript: and credentials',async()=>{for(const ep of ['not a url','http://evil.example/x','javascript:alert(1)','https://u:p@host/x','https://'+'a'.repeat(300)]){expect((await resolveProvider(reader({'caelivren-supplier.eth':{addr:SUP,endpoint:ep}}),'caelivren-supplier.eth',expectSup)).status).toBe('ENDPOINT_MALFORMED');}});
 it('INVALID_NAME for non-normalized input',async()=>{expect((await resolveProvider(reader({}),'Caelivren-Supplier.eth',expectSup)).status).toBe('INVALID_NAME');});
 it('RESOLUTION_ERROR when the RPC fails without exposing provider diagnostics',async()=>{const r=await resolveProvider(reader({},100n,true),'caelivren-supplier.eth',expectSup);expect(r.status).toBe('RESOLUTION_ERROR');expect(r.detail).toBe('Sepolia ENS resolution could not complete. Retry shortly.');});
 it('a changed endpoint invalidates a prior resolution; fresh discovery picks up the new value without code edits',async()=>{
  const rd=reader({'caelivren-supplier.eth':{addr:SUP,endpoint:EP}});const first=await resolveProvider(rd,'caelivren-supplier.eth',expectSup);expect(first.status).toBe('OK');
  rd.bump();rd.set('caelivren-supplier.eth',{addr:SUP,endpoint:'https://supplier.example/manifest'});
  const stale=await assertStillCurrent(rd,first,expectSup);expect(stale.status).toBe('RESOLUTION_ERROR');expect(stale.detail).toMatch(/changed since block 100/);
  const fresh=await resolveProvider(rd,'caelivren-supplier.eth',expectSup);expect(fresh.status).toBe('OK');expect(fresh.endpoint).toBe('https://supplier.example/manifest');expect(fresh.block).toBe('101');});
 it('checkEndpoint accepts https and local http only',()=>{expect(checkEndpoint('https://a.b/c')).toBeNull();expect(checkEndpoint(EP)).toBeNull();expect(checkEndpoint('http://10.0.0.1/x')).not.toBeNull();});
});
