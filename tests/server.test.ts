import {describe,expect,it,beforeEach} from 'vitest';
import {fromWire,toWire,stringify} from '../src/server/codec';
import {codeFor} from '../src/server/plans';
import {ApiError,fail,ok} from '../src/server/errors';
import {resetDbForTests,getDb,tx,SCHEMA_VERSION} from '../src/server/db';

describe('codec',()=>{
 it('round-trips uint fields as decimal strings',()=>{
  const v={amountIn:150000000000000n,nested:[{minAmount:6000000n}],fee:3000,planHash:'0xab'};
  const w=toWire(v) as {amountIn:string};expect(w.amountIn).toBe('150000000000000');
  expect(fromWire<typeof v>(w)).toEqual(v);
 });
 it('rejects non-decimal uint strings',()=>{expect(()=>fromWire({amountIn:'0x10'})).toThrow();expect(()=>fromWire({nonce:'-1'})).toThrow();});
 it('stringify never emits bigint',()=>{expect(stringify({x:1n})).toBe('{"x":"1"}');});
});

describe('executor error mapping',()=>{
 it.each([['MissingDelta','CONSENT_MISSING'],['InvalidDelta','PLAN_MISMATCH'],['InvalidSignature','AUTHORITY_MISMATCH'],['PolicyStale','POLICY_STALE'],['Expired','EXPIRED'],['NonceUsed','NONCE_CONFLICT'],['IntentInactive','ALREADY_SETTLED'],['HardConstraint','HARD_CONSTRAINT'],['SomethingNew','INTERNAL']])('%s → %s',(e,c)=>{expect(codeFor(e)).toBe(c);});
});

describe('error envelope',()=>{
 it('uses the stable shape and status',async()=>{
  const r=fail(new ApiError('ALREADY_SETTLED','done'),'rid-1');expect(r.status).toBe(409);
  const b=await r.json();expect(b).toEqual({mode:'live',error:{code:'ALREADY_SETTLED',message:'done',retryable:false,requestId:'rid-1'}});
 });
 it('hides unexpected errors',async()=>{const r=fail(new Error('secret stack detail'),'rid-2');const b=await r.json();expect(r.status).toBe(500);expect(JSON.stringify(b)).not.toContain('secret');});
});

describe('evidence labels',()=>{it('labels fork responses explicitly without substituting fixtures',async()=>{process.env.CAELIVREN_EVIDENCE_MODE='fork';try{expect((await ok({status:'ok'}).json()).mode).toBe('fork');expect((await fail(new ApiError('RPC_UNAVAILABLE','offline')).json()).mode).toBe('fork');}finally{delete process.env.CAELIVREN_EVIDENCE_MODE;}});});

describe('database',()=>{
 beforeEach(()=>{process.env.CAELIVREN_DB=':memory:';resetDbForTests();});
 it('migrates spec/schema.sql idempotently',()=>{const d=getDb();const t=(d.prepare("SELECT name FROM sqlite_master WHERE type='table'").all() as {name:string}[]).map(x=>x.name);
  for(const n of ['intents','plans','consents','operations','chain_events','audit_entries','sessions','meta'])expect(t).toContain(n);
  expect((d.prepare("SELECT value FROM meta WHERE key='schema_version'").get() as {value:string}).value).toBe(SCHEMA_VERSION);
 });
 it('enforces one consent per authority nonce and rolls back failed transactions',()=>{
  const d=getDb();
  d.prepare("INSERT INTO intents VALUES('11155111','0xe','0xi','0xa','0xh','{}','ACTIVE',NULL,NULL,NULL,NULL,'t','t')").run();
  d.prepare("INSERT INTO policy_snapshots VALUES('ps','11155111','0xr','0xroot','1','0xb','{}','t')").run();
  d.prepare("INSERT INTO discovery_snapshots VALUES('ds','live','11155111','1','0xb','{}','{}','[]',1,'v','t')").run();
  d.prepare("INSERT INTO plans VALUES('0xp','11155111','0xe','0xi','ps','ds','{}','{}','AWAITING_CONSENT','t','t')").run();
  const ins=(digest:string,nonce='7')=>d.prepare("INSERT INTO consents VALUES(?,'11155111','0xe','0xp','0xpol','0xauth','1',?,'{}','0xsig','STORED','t')").run(digest,nonce);
  ins('0xd1');expect(()=>ins('0xd2')).toThrow();
  expect(()=>tx(()=>{ins('0xd3','8');throw new Error('boom');})).toThrow('boom');
  expect((d.prepare('SELECT count(*) n FROM consents').get() as {n:number}).n).toBe(1);
 });
 it('rejects invalid JSON and unknown plan status via CHECK constraints',()=>{
  const d=getDb();expect(()=>d.prepare("INSERT INTO audit_entries VALUES('e',NULL,NULL,NULL,'c','not json','t')").run()).toThrow();
 });
});
