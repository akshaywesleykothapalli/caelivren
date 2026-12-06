import {foundryBinary} from './foundry-bin.mjs';
/** LOCAL FORK ONLY. F3 HTTP-level rehearsal of the multi-party consent flow: a production build (`next start`) runs
 *  against a disposable Sepolia fork with a throwaway SQLite file. Every step goes through real /api/v1 routes and pages:
 *  - discovery follows the ENS endpoint record (repointed on the fork at this server's own manifest route);
 *  - the authority loads the plan, checks it hashes to its link, fetches its typed data, checks it, signs with a
 *    locally built domain and submits;
 *  - the owner side runs preflight and prepare (Idempotency-Key), then decodes and re-hashes the prepared calldata;
 *  - the server reports CONFIRMED only after IntentSettled.
 *  Two fork-only shortcuts: the Treasury signer is rotated to a throwaway key, and the governed account is
 *  impersonated to send the prepared call, instead of an owner-signed Bloxchain meta-transaction. Not public evidence.
 *  Usage: npx tsx scripts/rehearse-http.ts [--hold]  (run `npm run build` first). Output: [path.json] or evidence/F4-http-rehearsal.json (the F3 run is kept in evidence/F3-http-rehearsal.json) */
// Local-fork evidence uses one block, not Ethereum consensus finality.
process.env.CAELIVREN_CONFIRMATIONS='1';
process.env.CAELIVREN_EVIDENCE_MODE='fork';
import {spawn,type ChildProcess} from 'node:child_process';
import {writeFile,unlink} from 'node:fs/promises';
import assert from 'node:assert/strict';
import {createPublicClient,createTestClient,createWalletClient,decodeFunctionData,http,parseAbi,parseEther,keccak256,stringToHex,type Abi,type Address,type Hex,type PublicClient} from 'viem';
import {sepolia} from 'viem/chains';
import {ABIS,RoleConfigActionType,encodeCreateRole,encodeAddWallet,getOfficialAddress} from '@bloxchain/sdk';
import {privateKeyToAccount,generatePrivateKey} from 'viem/accounts';
import {sepoliaClient} from '../src/adapters/bloxchain';
import {checkRequest,planIntegrity,type PlanView} from '../src/client/consent-check';
import {fromWire} from '../src/server/codec';
import {domain,hashPlan,policyId} from '../src/protocol/hashes';
import {signingTypes} from '../src/protocol/signing-types';
import type {ConsentDelta,SettlementPlan} from '../src/protocol/types';

type Jar={cookie:string;csrf:string};let activeJar:Jar|undefined;
const hold=process.argv.includes('--hold');
const fport=8556,rpc=`http://127.0.0.1:${fport}`,aport=3011,app=`http://127.0.0.1:${aport}`,DB='data/rehearsal-http.sqlite';
const forkSource=process.env.SEPOLIA_RPC_URL??'https://ethereum-sepolia-rpc.publicnode.com';
const sourceBlock=((await sepoliaClient().getBlockNumber())-3n).toString();
const kids:ChildProcess[]=[];
const anvil=spawn(foundryBinary('anvil'),['--port',String(fport),'--silent','--fork-url',forkSource,'--fork-block-number',sourceBlock,'--no-storage-caching','--gas-limit','200000000','--hardfork','osaka','--timeout','20000','--retries','2'],{stdio:['ignore','ignore','pipe']});kids.push(anvil);
const chain={...sepolia,rpcUrls:{default:{http:[rpc]}}};
const pc=createPublicClient({chain,transport:http(rpc,{timeout:120000})}) as PublicClient;const tc=createTestClient({chain,mode:'anvil',transport:http(rpc)});
const report:{mode:string;sourceBlock:string;checkedAt:string;app:string;steps:Record<string,unknown>[];status:string;error?:string}={mode:'local-sepolia-fork HTTP rehearsal against `next start` (impersonated account, rotated Treasury key on fork; not public evidence)',sourceBlock,checkedAt:new Date().toISOString(),app,steps:[],status:'RUNNING'};
const step=(name:string,data:Record<string,unknown>={})=>{report.steps.push({name,...JSON.parse(JSON.stringify(data,(_k,v)=>typeof v==='bigint'?v.toString():v))});console.log('✓',name);};
const js=(v:unknown)=>JSON.stringify(v,(_k,x)=>typeof x==='bigint'?x.toString():x).slice(0,600);
type Res<T>={status:number;body:T&{error?:{code:string}};headers:Headers};
async function call<T=Record<string,unknown>>(path:string,o:{method?:string;body?:unknown;headers?:Record<string,string>}={}):Promise<Res<T>>{
 const r=await fetch(app+path,{method:o.method??'GET',headers:{'content-type':'application/json',...(o.method==='POST'?{origin:app,'idempotency-key':crypto.randomUUID()}:{}),...(activeJar?{cookie:activeJar.cookie,'x-csrf-token':activeJar.csrf}:{}),...o.headers},body:o.body===undefined?undefined:JSON.stringify(o.body,(_k,v)=>typeof v==='bigint'?v.toString():v)});
 const text=await r.text();let body:unknown;try{body=fromWire(JSON.parse(text));}catch{body={html:text.length};}
 return {status:r.status,body:body as T&{error?:{code:string}},headers:r.headers};
}
try{
 for(let i=0;;i++){try{await pc.getChainId();break;}catch{if(i>480||anvil.exitCode!==null)throw new Error('fork did not start');await new Promise(r=>setTimeout(r,250));}}
 process.env.SEPOLIA_RPC_URL=rpc;
 const {PUBLIC_SETUP:S}=await import('../src/setup/public-config');const {buildHard,pools,intentIdFor,SWAP}=await import('../src/swap/live');const {ENS_NAMES,ENDPOINT_KEY}=await import('../src/ens/config');
 const ev=JSON.parse(await (await import('node:fs/promises')).readFile('evidence/governed-setup.json','utf8'));
 const executor=ev.steps.executor.address as Address,registry=ev.steps.registry.address as Address;
 const exAbi=JSON.parse(await (await import('node:fs/promises')).readFile('out/ConsentExecutor.sol/ConsentExecutor.json','utf8')).abi as Abi;
 const regAbi=JSON.parse(await (await import('node:fs/promises')).readFile('out/PolicyRegistry.sol/PolicyRegistry.json','utf8')).abi as Abi;
 const send=async(from:Address,address:Address,abi:Abi,functionName:string,args:unknown[]=[],value?:bigint)=>{await tc.impersonateAccount({address:from});await tc.setBalance({address:from,value:parseEther('1')});const w=createWalletClient({chain,account:from,transport:http(rpc)});const h=await w.writeContract({chain,account:from,address,abi,functionName,args,value} as never);const r=await pc.waitForTransactionReceipt({hash:h});assert.equal(r.status,'success',functionName);return h;};
 const acct=S.account as Address;const erc=parseAbi(['function deposit() payable','function approve(address,uint256) returns(bool)']);
 // Fork-only setup
 const apiActor=privateKeyToAccount(generatePrivateKey());
 const {officialNetwork}=await import('../src/adapters/bloxchain');const rbacDefinitions=getOfficialAddress(officialNetwork().network,'RuntimeRBACDefinitions');
 const roleName='HTTP_API_ACTOR',actorRole=keccak256(stringToHex(roleName));
 await send(acct,acct,(ABIS as unknown as Record<string,Abi>).RuntimeRBAC,'executeRoleConfigBatch',[[{actionType:RoleConfigActionType.CREATE_ROLE,data:encodeCreateRole(pc,rbacDefinitions,roleName,1n)},{actionType:RoleConfigActionType.ADD_WALLET,data:encodeAddWallet(pc,rbacDefinitions,actorRole,apiActor.address)}]]);
 const treasury=privateKeyToAccount(generatePrivateKey());const tId=policyId(acct,1);
 const pol=await pc.readContract({address:registry,abi:regAbi,functionName:'getPolicy',args:[tId]}) as {version:bigint};
 await send(S.signers[0] as Address,registry,regAbi,'rotateSigner',[acct,1,pol.version,treasury.address]);
 await send(acct,S.tokenIn as Address,erc as Abi,'deposit',[],SWAP.amountIn);
 const b=await pc.getBlock();const {uniswap}=await import('../src/adapters/bloxchain');const factory=uniswap.factory;
 const poolByFee=await pools(pc,factory,S.tokenIn as Address,S.tokenOut as Address,b.number!);
 const hard=buildHard(acct,ENS_NAMES[1].addr,S.tokenIn as Address,S.tokenOut as Address,poolByFee,b.timestamp);
 const nonce=await pc.readContract({address:executor,abi:exAbi,functionName:'accountIntentNonce',args:[acct]}) as bigint;const intentId=intentIdFor(11155111,executor,acct,nonce);
 await send(acct,executor,exAbi,'registerIntent',[hard]);await send(acct,S.tokenIn as Address,erc as Abi,'approve',[executor,SWAP.amountIn]);
 const dnsName=('0x'+['caelivren-supplier','eth'].map(l=>l.length.toString(16).padStart(2,'0')+Buffer.from(l).toString('hex')).join('')+'00') as Hex;
 await send('0x6A1eF9a9BEd3416FcECB75e0F7E6C210B2Ab493f',('0x8163665CF1226F43846001b3a7C35988750901Ce'),parseAbi(['function setText(bytes name,string key,string value)']) as Abi,'setText',[dnsName,ENDPOINT_KEY,`${app}/api/supplier/manifest`]);
 step('Fork-only setup: Treasury key rotated, intent registered, account funded/approved, ENS endpoint → this server',{intentId,treasury:treasury.address});
 // Start the production server against the fork
 await unlink(DB).catch(()=>{});await unlink(DB+'-wal').catch(()=>{});await unlink(DB+'-shm').catch(()=>{});
 const srv=spawn('node_modules/.bin/next',['start','-p',String(aport),'-H','127.0.0.1'],{env:{...process.env,SEPOLIA_RPC_URL:rpc,CAELIVREN_DB:DB,CAELIVREN_LOCAL_ENDPOINTS:'1',CAELIVREN_ORIGIN:app,NODE_ENV:'production',NEXT_TELEMETRY_DISABLED:'1'},stdio:['ignore','pipe','pipe']});kids.push(srv);let srvLog='';srv.stdout?.on('data',d=>{srvLog+=String(d);});srv.stderr?.on('data',d=>{srvLog+=String(d);});
 for(let i=0;;i++){try{const r=await fetch(`${app}/api/v1/health`);if(r.status===200)break;}catch{}if(i>240||srv.exitCode!==null)throw new Error('app did not start: '+srvLog.slice(-400));await new Promise(r=>setTimeout(r,250));}
 const healthEvidence=await call('/api/v1/health');assert.equal(healthEvidence.body.mode,'fork');
 step('next start (production build) serving /api/v1 against the fork',{health:200,evidenceMode:healthEvidence.body.mode});
 for(let i=0;;i++){const recovery=await call(`/api/v1/intents/${intentId}`);if(recovery.status===200)break;if(recovery.status!==503||i>=20)throw new Error('Recovery readiness failed: '+js(recovery.body));await new Promise(r=>setTimeout(r,250));}
 step('Recovery reaches its confirmation target before authenticated mutations');

 // The two authentication signers are throwaway keys. Their role/authority enrollment exists on this fork only.
 const authenticate=async(signer:typeof treasury):Promise<Jar>=>{
  const c=await fetch(app+'/api/v1/auth/challenge',{method:'POST',headers:{origin:app,'content-type':'application/json'},body:JSON.stringify({address:signer.address,chainId:11155111})});assert.equal(c.status,201);const ch=await c.json();
  const signature=await signer.signMessage({message:ch.message});const r=await fetch(app+'/api/v1/auth/session',{method:'POST',headers:{origin:app,'content-type':'application/json'},body:JSON.stringify({challengeId:ch.challengeId,signature})});assert.equal(r.status,201);const b=await r.json();return {cookie:r.headers.get('set-cookie')!.split(';')[0],csrf:b.csrfToken};
 };
 const anonymous=await call(`/api/v1/intents/${intentId}/discover`,{method:'POST',body:{supplierName:'caelivren-supplier.eth'}});assert.equal(anonymous.status,401);
 const actorJar=await authenticate(apiActor),treasuryJar=await authenticate(treasury);activeJar=actorJar;
 const crossOrigin=await call(`/api/v1/intents/${intentId}/discover`,{method:'POST',body:{supplierName:'caelivren-supplier.eth'},headers:{origin:'https://wrong-origin.invalid'}});assert.equal(crossOrigin.status,403);
 const noCsrf=await call(`/api/v1/intents/${intentId}/discover`,{method:'POST',body:{supplierName:'caelivren-supplier.eth'},headers:{'x-csrf-token':''}});assert.equal(noCsrf.status,403);
 step('Wallet login and mutation boundary: anonymous 401; foreign origin and missing CSRF 403; separate actor and Treasury sessions',{apiActor:apiActor.address,treasury:treasury.address,actorRole:'fork-only API membership; no chain execution grant'});

 const draft=await call<{intentId:Hex;status:string;calldata:Hex}>('/api/v1/intents',{method:'POST',body:{account:acct,hardConstraints:hard}});assert.equal(draft.status,201,js(draft.body));assert.equal(draft.body.status,'DRAFT');assert.equal(decodeFunctionData({abi:exAbi,data:draft.body.calldata}).functionName,'registerIntent');
 activeJar=undefined;const privateDraft=await call(`/api/v1/intents/${draft.body.intentId}`);assert.equal(privateDraft.status,401);activeJar=actorJar;
 const ownDraft=await call<{intent:{status:string}}>(`/api/v1/intents/${draft.body.intentId}`);assert.equal(ownDraft.status,200,js(ownDraft.body));assert.equal(ownDraft.body.intent.status,'DRAFT');assert.equal(Number(await pc.readContract({address:executor,abi:exAbi,functionName:'status',args:[draft.body.intentId]})),0);
 step('Registration API prepares exact calldata; unregistered draft is participant-only and remains absent on-chain',{intentId:draft.body.intentId,status:'DRAFT'});

 // Owner side: discover
 const d=await call<{selectedPlanHash:Hex;plans:{planHash:Hex;fee:number;required:unknown[]}[];manifest:{url:string;digest:Hex}}>(`/api/v1/intents/${intentId}/discover`,{method:'POST',body:{supplierName:'caelivren-supplier.eth'}});
 assert.equal(d.status,200,js(d.body));const sel=d.body.selectedPlanHash;assert(sel);assert(d.body.plans.length>=2);
 assert.equal(d.body.manifest.url,`${app}/api/supplier/manifest`);
 step('POST discover: manifest from this server (via ENS), plans persisted, selected plan returned',{selected:sel,plans:d.body.plans.map(p=>({planHash:p.planHash,fee:p.fee,atoms:p.required.length})),manifest:d.body.manifest});
 const other=d.body.plans.find(p=>p.planHash!==sel)!.planHash;

 const manifest=await call<{candidates:{planHash:Hex}[];scope:{globalOptimality:boolean}}>(`/api/v1/intents/${intentId}/candidates`);assert.equal(manifest.status,200);assert(manifest.body.candidates.some(c=>c.planHash===sel));assert.equal(manifest.body.scope.globalOptimality,false);assert(!JSON.stringify(manifest.body,(_k,v)=>typeof v==='bigint'?v.toString():v).includes('\"signature\":'));step('Public candidate export includes diagnostics and frozen discovery evidence; signatures remain redacted',{candidates:manifest.body.candidates.length});
 // Authority side: open link, verify, sign
 const page=await call(`/consent/${sel}`);assert.equal(page.status,200);
 const pv=await call<PlanView>(`/api/v1/plans/${sel}`);assert.equal(pv.status,200);
 assert(planIntegrity(pv.body,sel),'plan does not hash to link');assert.equal(pv.body.requirements.length,1);
 const atom=pv.body.requirements[0].atom;assert.equal(atom.authority.toLowerCase(),treasury.address.toLowerCase());
 step('Authority opens /consent/<planHash>: page 200, plan re-hashed locally to the link, one Treasury exception listed',{atom:{kind:atom.kind,oldValue:atom.oldValue,newValue:atom.newValue}});
 const cr=await call<{typedData:{primaryType:string;types:Record<string,unknown>;message:ConsentDelta}}>(`/api/v1/plans/${sel}/consent-request?atom=0`);assert.equal(cr.status,200);
 assert.equal(checkRequest(cr.body.typedData,pv.body,atom),null);
 assert.match(String(checkRequest({...cr.body.typedData,message:{...cr.body.typedData.message,planHash:other}},pv.body,atom)),/different plan/);
 const msg=cr.body.typedData.message;const dom=domain(11155111,executor);const types={ConsentDelta:signingTypes.ConsentDelta};
 const sig=await treasury.signTypedData({domain:dom,types,primaryType:'ConsentDelta',message:msg});
 const strangerSig=await privateKeyToAccount(generatePrivateKey()).signTypedData({domain:dom,types,primaryType:'ConsentDelta',message:msg});
 activeJar=treasuryJar;
 const bad=await call(`/api/v1/plans/${sel}/consents`,{method:'POST',body:{delta:msg,signature:strangerSig}});assert.equal(bad.status,403);assert.equal(bad.body.error?.code,'AUTHORITY_MISMATCH');
 const wrongPlan=await call(`/api/v1/plans/${other}/consents`,{method:'POST',body:{delta:msg,signature:sig}});assert.equal(wrongPlan.status,409);assert.equal(wrongPlan.body.error?.code,'PLAN_MISMATCH');
 const c1=await call<{stored:boolean;digest:Hex}>(`/api/v1/plans/${sel}/consents`,{method:'POST',body:{delta:msg,signature:sig}});assert.equal(c1.status,201);
 const c2=await call<{duplicate:boolean}>(`/api/v1/plans/${sel}/consents`,{method:'POST',body:{delta:msg,signature:sig}});assert.equal(c2.status,200);assert.equal(c2.body.duplicate,true);
 const pub=await call<{consents:Record<string,unknown>[]}>(`/api/v1/plans/${sel}/consents`);assert.equal(pub.body.consents.length,1);assert(!('signature' in pub.body.consents[0]));
 step('Consent over HTTP: request checked before signing; stranger → 403, other plan → 409; stored 201; repeat 200; public read redacts the signature',{digest:c1.body.digest});

 // Owner side: preflight, prepare, verify, settle
 const authorityCannotPrepare=await call(`/api/v1/plans/${sel}/preflight`,{method:'POST',body:{}});assert.equal(authorityCannotPrepare.status,403);activeJar=actorJar;
 const pf=await call<{ready:boolean;result:string}>(`/api/v1/plans/${sel}/preflight`,{method:'POST',body:{}});assert.equal(pf.status,200);assert.equal(pf.body.ready,true);
 const noKey=await call(`/api/v1/plans/${sel}/settle`,{method:'POST',body:{},headers:{'idempotency-key':''}});assert.equal(noKey.status,400);
 const key=crypto.randomUUID();
 const prep=await call<{operationId:string;calldata:Hex;target:Address;account:Address}>(`/api/v1/plans/${sel}/settle`,{method:'POST',body:{},headers:{'idempotency-key':key}});assert.equal(prep.status,202,js(prep.body));
 const again=await call<{operationId:string}>(`/api/v1/plans/${sel}/settle`,{method:'POST',body:{},headers:{'idempotency-key':key}});assert.equal(again.body.operationId,prep.body.operationId);
 const dec=decodeFunctionData({abi:exAbi,data:prep.body.calldata});assert.equal(dec.functionName,'settle');
 assert.equal(hashPlan((dec.args as unknown[])[0] as SettlementPlan,11155111,executor),sel);assert.equal(prep.body.target.toLowerCase(),executor.toLowerCase());
 step('Preflight ready; settle without Idempotency-Key → 400; prepared 202 (same key → same operation); calldata decodes to settle() for exactly this plan',{operationId:prep.body.operationId});
 if(hold){console.log(`HOLD consent page: ${app}/consent/${sel}`);}
 await tc.impersonateAccount({address:acct});const w=createWalletClient({chain,account:acct,transport:http(rpc)});
 const h=await w.sendTransaction({chain,account:acct,to:prep.body.target,data:prep.body.calldata});await pc.waitForTransactionReceipt({hash:h});
 const sub=await call(`/api/v1/operations/${prep.body.operationId}/submitted`,{method:'POST',body:{txHash:h}});assert.equal(sub.status,202,js(sub.body));
 const op=await call<{status:string;detail:Record<string,unknown>}>(`/api/v1/operations/${prep.body.operationId}`);assert.equal(op.body.status,'CONFIRMED');
 step('Prepared call sent as the account (fork impersonation); tx recorded; operation CONFIRMED from IntentSettled',{txHash:h,detail:op.body.detail});
 const after=await call(`/api/v1/plans/${sel}/settle`,{method:'POST',body:{},headers:{'idempotency-key':crypto.randomUUID()}});assert.equal(after.status,409);
 activeJar=treasuryJar;
 const late=await call(`/api/v1/plans/${sel}/consents`,{method:'POST',body:{delta:msg,signature:sig}});assert.notEqual(late.status,201);
 activeJar=actorJar;
 const cNoKey=await call(`/api/v1/intents/${intentId}/cancel`,{method:'POST',body:{},headers:{'idempotency-key':''}});assert.equal(cNoKey.status,400);
 const cAfter=await call(`/api/v1/intents/${intentId}/cancel`,{method:'POST',body:{},headers:{'idempotency-key':crypto.randomUUID()}});assert.equal(cAfter.status,409);
 activeJar=treasuryJar;
 const bAfter=await call(`/api/v1/plans/${sel}/consents/${c1.body.digest}/burn`,{method:'POST',body:{},headers:{'idempotency-key':crypto.randomUUID()}});assert.equal(bAfter.status,409);
 step('After settlement: new prepare 409; consent submission no longer stores; cancel without key 400, cancel 409; burning the consumed consent 409',{prepare:after.body.error?.code,consent:late.status,cancel:cAfter.body.error?.code,burn:bAfter.body.error?.code});
 const life=await call<{intent:{status:string};plans:{planHash:string;status:string}[];operations:{status:string}[]}>(`/api/v1/intents/${intentId}`);
 assert.equal(life.body.intent.status,'SETTLED');assert.equal(life.body.plans.find(p=>p.planHash===sel)?.status,'CONFIRMED');assert.equal(life.body.operations[0].status,'CONFIRMED');
 const aud=await call<{entries:{category:string}[]}>(`/api/v1/intents/${intentId}/audit`);const cats=aud.body.entries.map(e=>e.category);
 for(const c of ['discover','consent','settle-prepared','operation-submitted','operation'])assert(cats.includes(c),c);
 const lp=await call(`/intents/${intentId}`);assert.equal(lp.status,200);
 const pv2=await call<PlanView>(`/api/v1/plans/${sel}`);assert.equal(pv2.body.status,'CONFIRMED');assert.equal(pv2.body.requirements[0].consentStatus,'CONSUMED');
 step('Lifecycle: intent SETTLED, plan CONFIRMED, operation CONFIRMED; plan shows its consent CONSUMED; audit has discover/consent/settle-prepared/operation-submitted/operation; /intents page 200',{audit:cats});
 report.status='PASS';
 if(hold){console.log(`HOLD lifecycle page: ${app}/intents/${intentId}`);console.log('HOLD ready');await new Promise<void>(r=>{process.on('SIGTERM',()=>r());process.on('SIGINT',()=>r());});}
}catch(e){report.status='FAIL';report.error=String((e as Error).stack??e).slice(0,1500);console.error(report.error);}
finally{for(const k of kids)k.kill('SIGTERM');await writeFile(process.argv.find(a=>a.endsWith('.json'))??'evidence/F4-http-rehearsal.json',JSON.stringify(report,null,2)+'\n');console.log(report.status);process.exit(report.status==='PASS'?0:1);}
