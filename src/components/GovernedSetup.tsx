'use client';
/**
 * Governed setup panel (P1 step 6). Every action is a MetaMask request the user reviews: the owner deploys and signs,
 * the broadcaster submits. Signed meta-transactions stay in memory only. Status comes from Sepolia reads; the local
 * record (addresses and hashes, public data only) just remembers what this browser sent.
 */
import {useCallback,useEffect,useMemo,useState} from 'react';
import {createPublicClient,createWalletClient,custom,http,formatEther,type Abi,type Address,type Hex,type PublicClient,type WalletClient} from 'viem';
import {sepolia} from 'viem/chains';
import type {MetaTransaction} from '@bloxchain/sdk';
import {GuardController} from '@bloxchain/sdk';
import {functionDefs,guardRequest,roleRequest,revokeRequest,simulateGovernedCall,ROLES,enrollRequest,signRequest,submitSigned,replayExact,mutateEnroll,deploy,readSetupState,confirmGoverned,receiptStatus,INNER_GAS_LIMIT,OUTER_GAS_LIMIT,META_TTL_SECONDS,type SetupConfig,type MetaRequest,type Artifact} from '@/src/setup/governed';
import {publicSepolia} from '@/src/client/public-sepolia';
import {isProtectedWallet,SEPOLIA_CHAIN_HEX,type Provider} from '@/src/wallet/testnet';

type Served={account:Address;owner:Address;broadcaster:Address;recovery:Address;signers:[Address,Address,Address];tokenIn:Address;tokenOut:Address;broadcasterFundingWei:string;guardDefinitions:Address;rbacDefinitions:Address;uniswapFactory:Address;uniswapRouter:Address;deployed:{registry:Address;executor:Address}|null;artifacts:{registry:Artifact;executor:Artifact};error?:string};
type Rec={registry?:Address;registryTx?:Hex;executor?:Address;executorTx?:Hex;fundTx?:Hex;guardTx?:Hex;roleTx?:Hex;mutatedTx?:Hex;ownerSubmitTx?:Hex;enrollTx?:Hex;replayTx?:Hex;revokeTx?:Hex;revokeRefusal?:string};
type ChainState=Awaited<ReturnType<typeof readSetupState>>&{broadcasterWei?:string};
const KEY='caelivren.governedSetup.v1';
const REJECT_GAS=30_000_000n; // explicit limit so intended rejections are mined, not blocked by wallet estimation
const tx=(h?:string)=>h?<a href={`https://sepolia.etherscan.io/tx/${h}`} target="_blank" rel="noreferrer">{h.slice(0,10)}…{h.slice(-6)} ↗</a>:null;
const addr=(a?:string)=>a?<a href={`https://sepolia.etherscan.io/address/${a}`} target="_blank" rel="noreferrer">{a.slice(0,8)}…{a.slice(-6)} ↗</a>:null;

export default function GovernedSetup(){
 const [served,setServed]=useState<Served|null>(null);const [connected,setConnected]=useState('');const [chainHex,setChainHex]=useState('');
 const [rec,setRec]=useState<Rec>({});const [state,setState]=useState<ChainState|null>(null);
 const [signed,setSigned]=useState<Partial<Record<MetaRequest['id'],MetaTransaction>>>({});
 const [busy,setBusy]=useState('');const [grants,setGrants]=useState<{owner:string[];broadcaster:string[]}|null>(null);const [message,setMessage]=useState('');
 const eth=()=>(window as unknown as {ethereum?:Provider}).ethereum;

 useEffect(()=>{fetch('/api/setup/config').then(r=>r.json()).then(setServed).catch(()=>setMessage('Setup configuration unavailable.'));try{setRec(JSON.parse(localStorage.getItem(KEY)||'{}'));}catch{}},[]);
 useEffect(()=>{const e=eth();if(!e?.on)return;const acc=(a:unknown)=>setConnected(((a as string[])[0]||'').toLowerCase());const ch=(c:unknown)=>setChainHex(String(c));e.on('accountsChanged',acc);e.on('chainChanged',ch);return()=>{e.removeListener?.('accountsChanged',acc);e.removeListener?.('chainChanged',ch);};},[]);
 const save=(patch:Rec)=>setRec(prev=>{const next={...prev,...patch};localStorage.setItem(KEY,JSON.stringify(next));return next;});

 const cfg=useMemo<SetupConfig|null>(()=>served&&!served.error?{chain:sepolia,account:served.account,owner:served.owner,broadcaster:served.broadcaster,guardDefinitions:served.guardDefinitions,rbacDefinitions:served.rbacDefinitions,uniswapFactory:served.uniswapFactory,uniswapRouter:served.uniswapRouter,tokenIn:served.tokenIn,tokenOut:served.tokenOut,signers:served.signers}:null,[served]);
 const abis=useMemo(()=>served&&!served.error?{registry:served.artifacts.registry.abi as Abi,executor:served.artifacts.executor.abi as Abi}:null,[served]);
 const contracts=rec.registry&&rec.executor?{registry:rec.registry,executor:rec.executor}:served?.deployed??null;
 const role=!cfg||!connected?'none':connected===cfg.owner.toLowerCase()?'owner':connected===cfg.broadcaster.toLowerCase()?'broadcaster':isProtectedWallet(connected)?'protected':'other';
 // Reads go through the wallet's own RPC: the public RPC fails to simulate Sepolia's high-gas calls (evidence/P0-baseline.md).
 const pc=useCallback(()=>createPublicClient({chain:sepolia,transport:eth()?custom(eth()!):http()}) as PublicClient,[]); // http() only when no wallet: used to encode requests, never to sign
 const wallet=useCallback(():WalletClient=>createWalletClient({chain:sepolia,transport:custom(eth()!),account:connected as Address}),[connected]);

 const refresh=useCallback(async()=>{if(!cfg||!abis)return;setState(null);setGrants(null);const c=publicSepolia();if(await c.getChainId()!==11155111)throw Error('RPC network mismatch');const s=await readSetupState(c,cfg,{registry:rec.registry??served?.deployed?.registry,executor:rec.executor??served?.deployed?.executor},abis) as ChainState;s.broadcasterWei=(await c.getBalance({address:cfg.broadcaster})).toString();setState(s);if(s.registryDeployed){try{const g=new GuardController(c,undefined,cfg.account,sepolia);const [o,b]=await Promise.all([ROLES.OWNER_ROLE,ROLES.BROADCASTER_ROLE].map(r=>g.getActiveRolePermissions(r,cfg.owner) as Promise<{functionSelector:string}[]>));setGrants({owner:o.map(x=>x.functionSelector.toLowerCase()),broadcaster:b.map(x=>x.functionSelector.toLowerCase())});}catch{setGrants(null);}}},[cfg,abis,chainHex,rec.registry,rec.executor,served,pc]);
 useEffect(()=>{refresh().catch(e=>setMessage('Status read failed: '+(e instanceof Error?e.message:String(e))));},[refresh]);

 async function connect(){const e=eth();if(!e){setMessage('Open this page in the browser with MetaMask.');return;}const a=await e.request({method:'eth_requestAccounts'}) as string[];setConnected((a[0]||'').toLowerCase());setChainHex(String(await e.request({method:'eth_chainId'})));}
 /** Runs one wallet action after re-checking network and role. Never retries automatically. */
 async function run(label:string,need:'owner'|'broadcaster',fn:()=>Promise<void>){
  setMessage('');if(!cfg){return;}if(!state)return setMessage('Refresh live account status before a wallet operation.');
  const e=eth();if(!e)return setMessage('MetaMask not found.');
  const [a]=await e.request({method:'eth_accounts'}) as string[];const ch=String(await e.request({method:'eth_chainId'}));
  if(ch!==SEPOLIA_CHAIN_HEX)return setMessage('Select Ethereum Sepolia in MetaMask. Nothing was requested.');
  const want=need==='owner'?cfg.owner:cfg.broadcaster;
  if((a||'').toLowerCase()!==want.toLowerCase())return setMessage(`Select ${need==='owner'?'Caelivren Test (owner)':'Caelivren Broadcaster'} ${want} in MetaMask, then reconnect. Nothing was requested.`);
  setBusy(label);try{await fn();await refresh();}catch(err){setMessage(`${label}: ${err instanceof Error?((err as {shortMessage?:string}).shortMessage??err.message).slice(0,400):String(err)}`);}finally{setBusy('');}
 }
 const requests=useMemo(()=>{if(!cfg||!abis||!contracts)return null;const c=pc();const defs=functionDefs(cfg,contracts,abis);return {guard:guardRequest(c,cfg,defs),role:roleRequest(c,cfg,defs),enroll:enrollRequest(cfg,contracts,abis.registry),revoke:revokeRequest(c,cfg,defs.filter(d=>d.label==='PolicyRegistry.enroll')),defs};},[cfg,abis,contracts?.registry,contracts?.executor,pc]); // eslint-disable-line react-hooks/exhaustive-deps

 if(!served)return <section className="panel setup-panel"><div className="section-kicker">03 / CONFIGURE GOVERNED PERMISSIONS</div><p>Loading setup configuration…</p></section>;
 if(served.error||!cfg||!abis)return <section className="panel setup-panel"><div className="section-kicker">03 / CONFIGURE GOVERNED PERMISSIONS</div><p className="notice">{served.error}</p></section>;

 const s=state;const funded=!!s?.broadcasterWei&&BigInt(s.broadcasterWei)>0n;
 const done={registry:!!s?.registryDeployed,executor:!!(s?.executorWiring as {ok?:boolean})?.ok,fund:funded,guard:!!s?.guardConfigured,role:!!rec.roleTx,mutated:!!rec.mutatedTx,ownerSubmit:!!rec.ownerSubmitTx,enroll:!!s?.enrolled,replay:!!rec.replayTx};
 const sign=(id:'guard'|'role'|'enroll'|'revoke')=>run(`Sign ${id}`,'owner',async()=>{const r=requests![id];const m=await signRequest(pc(),wallet(),cfg,r);setSigned(p=>({...p,[id]:m}));setMessage(`Owner signature for “${r.label}” recovered and matched. Switch MetaMask to the broadcaster to submit.`);});
 const submitOk=(id:'guard'|'role'|'enroll'|'revoke',key:'guardTx'|'roleTx'|'enrollTx'|'revokeTx')=>run(`Submit ${id}`,'broadcaster',async()=>{const r=requests![id];const m=signed[id];if(!m)throw new Error('Owner signature missing — sign first.');
  const h=await submitSigned(pc(),wallet(),cfg,r,m);
  // Once mined, the signed meta-tx is consumed even if its inner work failed: drop it so it is never resubmitted.
  setSigned(p=>{const n={...p};delete n[id];return n;});
  try{await confirmGoverned(pc(),cfg,h,[abis.registry,abis.executor]);}catch(err){const used=(await pc().getTransaction({hash:h})).gas;throw new Error(`${h} did not complete with gas limit ${used}${used<OUTER_GAS_LIMIT?` — below ${OUTER_GAS_LIMIT}: set the gas limit manually in MetaMask`:''} (${err instanceof Error?err.message.slice(0,160):String(err)}). The owner signature is used up — sign again before resubmitting.`);}
  save({[key]:h});setMessage(`${r.label}: confirmed, inner execution succeeded.`);});
 const rejectEnroll=(m:MetaTransaction)=>submitSigned(pc(),wallet(),cfg,requests!.enroll,m,{expectRevert:true,gas:REJECT_GAS});
 const submitReject=(label:string,need:'owner'|'broadcaster',key:'mutatedTx'|'ownerSubmitTx'|'replayTx',send:()=>Promise<Hex>)=>run(label,need,async()=>{const h=await send();const r=await receiptStatus(pc(),h);if(r.status!=='reverted')throw new Error(`Expected a rejection but ${h} succeeded. Stop and inspect.`);save({[key]:h});setMessage(`${label}: rejected on-chain as expected (block ${r.blockNumber}).`);});

 const Row=({n,title,who,ok,children}:{n:string;title:string;who:string;ok:boolean;children?:React.ReactNode})=><div className={'setup-step'+(ok?' done':'')}><div className="setup-step-head"><span className="setup-n">{ok?'✓':n}</span><strong>{title}</strong><span className="small-badge">{who}</span></div><div className="setup-step-body">{children}</div></div>;
 const Summary=({r}:{r:MetaRequest})=><ul className="setup-summary">{r.summary.map(x=><li key={x}>{x}</li>)}<li>Account {cfg.account} · inner gas cap {INNER_GAS_LIMIT.toString()} · signature valid {Number(META_TTL_SECONDS)/60} min</li></ul>;
 const busyAny=!!busy||!state;const enrollSel=requests?.defs.find(d=>d.label==='PolicyRegistry.enroll')?.selector.toLowerCase();const enrollRevoked=!!grants&&!!enrollSel&&!grants.owner.includes(enrollSel)&&!grants.broadcaster.includes(enrollSel);

 return <section className="panel setup-panel">
  <div className="section-kicker">03 / CONFIGURE GOVERNED PERMISSIONS <span className="small-badge">PUBLIC SEPOLIA · WALLET-APPROVED</span></div>
  <h2>Inspect governed permissions. Bootstrap only when needed.</h2>
  <p>Owner deploys and signs; the broadcaster submits. Each step opens MetaMask for your review. Status below is read from Sepolia. Rehearsed on a local fork: evidence/governed-setup-rehearsal.json.</p>
  <div className="notice"><strong>Review each prepared request.</strong> These are bootstrap and verification controls; refresh current status before repeating a recorded step. Review a fresh simulation and current fees. Wallet routing can alter target, calldata or gas. Keep policy signers as plain test EOAs.<details><summary>Historical demo settings (not current fee recommendations)</summary><p>The prior run used outer gas cap <code>{OUTER_GAS_LIMIT.toString()}</code>, rejection cap <code>30000000</code>, max base fee <code>0.005</code> gwei and priority <code>0.001</code> gwei. MetaMask&apos;s Added protection rerouted calls and dropped their gas limit. Compare any new wallet request with the prepared request and stop on a mismatch; do not copy historical settings without verification.</p></details></div>
  <div className="setup-connect"><button className="button compact" onClick={connect}>Connect selected MetaMask account</button>
   <span>{connected?<>{connected.slice(0,8)}…{connected.slice(-6)} · <strong>{role==='owner'?'Owner (Caelivren Test)':role==='broadcaster'?'Broadcaster':role==='protected'?'PROTECTED real-funds wallet — not usable':'Not a setup role'}</strong>{chainHex&&chainHex!==SEPOLIA_CHAIN_HEX?' · wrong network':''}</>:'No account connected'}</span>
   <button className="text-button" onClick={()=>refresh().catch(e=>setMessage('Status read failed: '+String((e as Error).message).split('\n')[0]))}>Refresh status</button></div>
  {!state&&<p className="muted" role="status">Waiting for verified account status. Wallet actions are disabled until live reads complete.</p>}{message&&<p className="notice" role="status">{message}</p>}
  {busy&&<p className="notice">Waiting: {busy}. Review the request in MetaMask.</p>}

  <Row n="1" title="Deploy PolicyRegistry" who="OWNER TX" ok={done.registry}>
   {rec.registry?<p>Registry {addr(rec.registry)} · {tx(rec.registryTx)}</p>:<p>Creates the policy registry (no admin role). ~8.2M gas.</p>}
   {!done.registry&&<button className="button compact primary" disabled={busyAny||role!=='owner'} onClick={()=>run('Deploy PolicyRegistry','owner',async()=>{const r=await deploy(pc(),wallet(),cfg,served.artifacts.registry,[]);save({registry:r.address,registryTx:r.hash});})}>Review deployment in wallet</button>}
  </Row>
  <Row n="2" title="Deploy ConsentExecutor" who="OWNER TX" ok={done.executor}>
   {rec.executor?<p>Executor {addr(rec.executor)} · {tx(rec.executorTx)} · wired to registry, Uniswap factory {addr(cfg.uniswapFactory)}, router {addr(cfg.uniswapRouter)}</p>:<p>Constructor args: registry, Uniswap factory {addr(cfg.uniswapFactory)}, router {addr(cfg.uniswapRouter)}. ~26.2M gas.</p>}
   {!done.executor&&<button className="button compact primary" disabled={busyAny||role!=='owner'||!done.registry} onClick={()=>run('Deploy ConsentExecutor','owner',async()=>{const r=await deploy(pc(),wallet(),cfg,served.artifacts.executor,[rec.registry,cfg.uniswapFactory,cfg.uniswapRouter]);save({executor:r.address,executorTx:r.hash});})}>Review deployment in wallet</button>}
  </Row>
  <Row n="3" title={`Fund broadcaster with ${formatEther(BigInt(served.broadcasterFundingWei))} test ETH`} who="OWNER TX" ok={done.fund}>
   <p>Broadcaster {addr(cfg.broadcaster)} balance: {s?.broadcasterWei?formatEther(BigInt(s.broadcasterWei)):'—'} test ETH {tx(rec.fundTx)}</p>
   {!done.fund&&<button className="button compact primary" disabled={busyAny||role!=='owner'} onClick={()=>run('Fund broadcaster','owner',async()=>{const h=await wallet().sendTransaction({account:cfg.owner,chain:sepolia,to:cfg.broadcaster,value:BigInt(served.broadcasterFundingWei)});save({fundTx:h});const r=await pc().waitForTransactionReceipt({hash:h,timeout:300_000});if(r.status!=='success')throw new Error('Funding transaction failed.');})}>Review transfer in wallet</button>}
  </Row>
  {[{id:'guard' as const,n:'4',title:'Register functions and whitelist targets',ok:done.guard,key:'guardTx' as const,ready:done.executor&&done.fund},{id:'role' as const,n:'5',title:'Grant sign/execute roles for those functions only',ok:done.role,key:'roleTx' as const,ready:done.guard}].map(st=><Row key={st.id} n={st.n} title={st.title} who="OWNER SIGNS · BROADCASTER TX" ok={st.ok}>
   {requests&&<Summary r={requests[st.id]}/>}{tx(rec[st.key])}
   {!st.ok&&<div className="setup-actions"><button className="button compact" disabled={busyAny||role!=='owner'||!st.ready||!requests} onClick={()=>sign(st.id)}>{signed[st.id]?'✓ Signed — re-sign':'Sign as owner'}</button><button className="button compact primary" disabled={busyAny||role!=='broadcaster'||!signed[st.id]} onClick={()=>submitOk(st.id,st.key)}>Submit as broadcaster</button></div>}
  </Row>)}
  <Row n="6" title="Enroll: one allowed operation, three refusals" who="OWNER SIGNS ONCE" ok={done.enroll&&done.mutated&&done.ownerSubmit&&done.replay}>
   {requests&&<Summary r={requests.enroll}/>}
   <div className="setup-actions"><button className="button compact" disabled={busyAny||role!=='owner'||!done.role||done.enroll||!requests} onClick={()=>sign('enroll')}>{signed.enroll?'✓ Signed — re-sign':'Sign enroll as owner'}</button></div>
   <div className="check-row"><strong>6a Refused: altered parameters, original signature</strong><span>{tx(rec.mutatedTx)}</span>{!done.mutated&&<button className="button compact" disabled={busyAny||role!=='broadcaster'||!signed.enroll||done.enroll} onClick={()=>submitReject('6a Mutated enroll','broadcaster','mutatedTx',()=>rejectEnroll(mutateEnroll(signed.enroll!,cfg,contracts!,abis.registry)))}>Submit as broadcaster (expect failure)</button>}</div>
   <div className="check-row"><strong>6b Refused: owner submits without broadcaster role</strong><span>{tx(rec.ownerSubmitTx)}</span>{!done.ownerSubmit&&<button className="button compact" disabled={busyAny||role!=='owner'||!signed.enroll||done.enroll} onClick={()=>submitReject('6b Owner submits','owner','ownerSubmitTx',()=>rejectEnroll(signed.enroll!))}>Submit as owner (expect failure)</button>}</div>
   <div className="check-row"><strong>6c Allowed: broadcaster submits the signed enroll</strong><span>{tx(rec.enrollTx)}{done.enroll?' · enrolled':''}</span>{!done.enroll&&<button className="button compact primary" disabled={busyAny||role!=='broadcaster'||!signed.enroll||!done.mutated||!done.ownerSubmit} onClick={()=>submitOk('enroll','enrollTx')}>Submit as broadcaster</button>}</div>
   <div className="check-row"><strong>6d Refused: replay of the consumed signature (exact 6c calldata)</strong><span>{tx(rec.replayTx)}</span>{!done.replay&&<button className="button compact" disabled={busyAny||role!=='broadcaster'||!rec.enrollTx||!done.enroll} onClick={()=>submitReject('6d Replay','broadcaster','replayTx',()=>replayExact(pc(),wallet(),cfg,rec.enrollTx!,REJECT_GAS))}>Submit replay (expect failure)</button>}</div>
  </Row>
  {requests&&<Row n="7" title="R1 Revoke bootstrap-only enroll; prove it is refused" who="OWNER SIGNS · BROADCASTER TX" ok={!!enrollRevoked&&!!rec.revokeRefusal?.startsWith('NoPermission')}>
   <p>Approved by the user on 5 December 2026 (evidence/P4-revocation-plan.md). Removes <code>enroll</code> from OWNER and BROADCASTER only. registerIntent, WETH.approve and settle stay granted for the demo.</p>
   <ul className="setup-summary">{requests.defs.map(d=><li key={d.selector}>{d.label} <code>{d.selector}</code>: owner {grants?(grants.owner.includes(d.selector.toLowerCase())?'granted':'not granted'):'—'} · broadcaster {grants?(grants.broadcaster.includes(d.selector.toLowerCase())?'granted':'not granted'):'—'}</li>)}</ul>
   <Summary r={requests.revoke}/>{tx(rec.revokeTx)}
   {!enrollRevoked&&<div className="setup-actions"><button className="button compact" disabled={busyAny||role!=='owner'||!done.enroll} onClick={()=>sign('revoke')}>{signed.revoke?'✓ Signed — re-sign':'Sign revocation as owner'}</button><button className="button compact primary" disabled={busyAny||role!=='broadcaster'||!signed.revoke} onClick={()=>submitOk('revoke','revokeTx')}>Submit as broadcaster</button></div>}
   <div className="check-row"><strong>7b Refused: fresh owner-signed enroll, broadcaster submission simulated (eth_call, nothing sent)</strong><span>{rec.revokeRefusal?<strong>{rec.revokeRefusal==='NoPermission'?'✓ NoPermission (refused)':rec.revokeRefusal}</strong>:'Read-only: no MetaMask window opens.'}</span>
    {enrollRevoked&&!rec.revokeRefusal?.startsWith('NoPermission')&&<><button className="button compact" disabled={busyAny||role!=='owner'} onClick={()=>sign('enroll')}>{signed.enroll?'✓ Signed — re-sign':'Sign fresh enroll as owner'}</button><button className="button compact" disabled={busyAny||!signed.enroll} onClick={async()=>{setBusy('7b simulate');setMessage('');try{const r=await simulateGovernedCall(pc(),cfg,signed.enroll!,cfg.broadcaster);setSigned(p=>{const n={...p};delete n.enroll;return n;});save({revokeRefusal:r});setMessage(r==='NoPermission'?'7b: refused with NoPermission as expected. Signature discarded.':`7b: unexpected result ${r}. Stop and inspect.`);}catch(err){save({revokeRefusal:'error: '+(err instanceof Error?err.message.slice(0,160):String(err))});}finally{setBusy('');}}}>Simulate broadcaster submission</button></>}
   </div>
  </Row>}
  <details><summary>Setup record (public addresses and hashes)</summary><pre>{JSON.stringify(rec,null,2)}</pre></details>
 </section>;
}
