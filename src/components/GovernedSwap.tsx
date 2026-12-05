'use client';
/**
 * Governed swap panel (P3, on /api/v1 since F3). The panel:
 *  - funds the governed account;
 *  - registers an intent;
 *  - approves the executor for exactly the plan input.
 * The server then discovers plans (ENS manifest, pinned quotes, solver) and stores them. Each authority signs its
 * plan-bound consent on /consent/<planHash> in its own browser and wallet. The server prepares the exact settle
 * call (Idempotency-Key), the owner signs it as a governed meta-transaction and the broadcaster submits it.
 * The operation is CONFIRMED only when IntentSettled names the plan. Every write is a MetaMask request.
 * Only public identifiers (tx hashes, intentId, planHash, operationId, prepared calldata) are kept in localStorage.
 */
import {useCallback,useEffect,useState} from 'react';
import {createPublicClient,createWalletClient,custom,decodeFunctionData,formatEther,formatUnits,parseAbi,type Abi,type Address,type Hex,type PublicClient,type WalletClient} from 'viem';
import {sepolia} from 'viem/chains';
import type {MetaTransaction} from '@bloxchain/sdk';
import {callRequest,signRequest,submitSigned,confirmGoverned,OUTER_GAS_LIMIT,type SetupConfig,type MetaRequest} from '@/src/setup/governed';
import {pools,buildHard,intentIdFor,SWAP} from '@/src/swap/live';
import {hashPlan} from '@/src/protocol/hashes';
import type {HardConstraints,RequiredAtom,SettlementPlan} from '@/src/protocol/types';
import {api,KIND_LABEL} from '@/src/client/api';
import type {PlanView} from './ConsentReview';
import {resolveProvider} from '@/src/ens/resolve';
import {ENS_NAMES} from '@/src/ens/config';
import {isProtectedWallet,SEPOLIA_CHAIN_HEX,type Provider} from '@/src/wallet/testnet';

type Served={account:Address;owner:Address;broadcaster:Address;signers:[Address,Address,Address];tokenIn:Address;tokenOut:Address;guardDefinitions:Address;rbacDefinitions:Address;uniswapFactory:Address;uniswapRouter:Address;uniswapQuoter:Address;registry:Address;executor:Address;artifacts:{registry:{abi:Abi};executor:{abi:Abi}};error?:string};
type Rec={fundDepositTx?:Hex;fundTransferTx?:Hex;hard?:HardConstraints;intentId?:Hex;intentTx?:Hex;approveTx?:Hex;planHash?:Hex;snapshotId?:string;settleKey?:string;operationId?:string;prepared?:Hex;settleTx?:Hex};
type Summary={planHash:Hex;title:string;fee:number;quotedAmountOut:bigint;minAmountOut:bigint;paretoStatus:string;hardRejections:string[];required:RequiredAtom[]};
type Discovery={snapshotId:string;sourceBlock:bigint;selectedPlanHash:Hex|null;plans:Summary[];manifest:{url:string;digest:Hex;universe:{fees:number[];excluded:string[]}};ens:{block:string|null}};
const KEY='caelivren.governedSwap.v1';
const enc=(v:unknown)=>JSON.stringify(v,(_k,x)=>typeof x==='bigint'?{$b:x.toString()}:x);
const dec=(s:string)=>JSON.parse(s,(_k,x)=>x&&typeof x==='object'&&'$b' in x?BigInt(x.$b):x);
const weth=parseAbi(['function deposit() payable','function transfer(address,uint256) returns(bool)','function approve(address,uint256) returns(bool)','function balanceOf(address) view returns(uint256)','function allowance(address,address) view returns(uint256)']);
const usdc=parseAbi(['function balanceOf(address) view returns(uint256)']);
const tx=(h?:string)=>h?<a href={`https://sepolia.etherscan.io/tx/${h}`} target="_blank" rel="noreferrer">{h.slice(0,10)}…{h.slice(-6)} ↗</a>:null;

export default function GovernedSwap(){
 const eth=()=>(window as unknown as {ethereum?:Provider}).ethereum;
 const [cfgS,setCfgS]=useState<Served|null>(null);const [rec,setRec]=useState<Rec>({});const [connected,setConnected]=useState('');
 const [signed,setSigned]=useState<Partial<Record<MetaRequest['id'],MetaTransaction>>>({});
 const [st,setSt]=useState<{accountWeth?:bigint;allowance?:bigint;status?:number;supplierUsdc?:bigint;ens?:string}>({});
 const [busy,setBusy]=useState('');const [msg,setMsg]=useState('');
 const [disc,setDisc]=useState<Discovery|null>(null);const [pv,setPv]=useState<PlanView|null>(null);const [pf,setPf]=useState<{ready:boolean;result:string;checkedBlock:bigint}|null>(null);const [op,setOp]=useState<{status:string;txHash:Hex|null;detail:Record<string,unknown>}|null>(null);
 useEffect(()=>{fetch('/api/setup/swap-config').then(r=>r.json()).then(setCfgS).catch(()=>setMsg('Swap configuration unavailable.'));try{const s=localStorage.getItem(KEY);if(s)setRec(dec(s));}catch{}},[]);
 useEffect(()=>{const e=eth();if(!e?.on)return;const acc=(a:unknown)=>setConnected(((a as string[])[0]||'').toLowerCase());e.on('accountsChanged',acc);e.request({method:'eth_accounts'}).then(a=>acc(a)).catch(()=>{});return()=>{e.removeListener?.('accountsChanged',acc);};},[]);
 const save=(p:Rec)=>setRec(prev=>{const n={...prev,...p};localStorage.setItem(KEY,enc(n));return n;});
 const pc=useCallback(()=>createPublicClient({chain:sepolia,transport:custom(eth()!)}) as PublicClient,[]);
 const wallet=useCallback(():WalletClient=>createWalletClient({chain:sepolia,transport:custom(eth()!),account:connected as Address}),[connected]);
 const cfg:SetupConfig|null=cfgS&&!cfgS.error?{chain:sepolia,account:cfgS.account,owner:cfgS.owner,broadcaster:cfgS.broadcaster,guardDefinitions:cfgS.guardDefinitions,rbacDefinitions:cfgS.rbacDefinitions,uniswapFactory:cfgS.uniswapFactory,uniswapRouter:cfgS.uniswapRouter,tokenIn:cfgS.tokenIn,tokenOut:cfgS.tokenOut,signers:cfgS.signers}:null;
 const exAbi=cfgS?.artifacts.executor.abi,regAbi=cfgS?.artifacts.registry.abi;
 const refresh=useCallback(async()=>{if(!cfgS||cfgS.error||!eth())return;if(String(await eth()!.request({method:'eth_chainId'}))!==SEPOLIA_CHAIN_HEX)return;const c=pc();
  const [accountWeth,allowance,supplierUsdc]=await Promise.all([c.readContract({address:cfgS.tokenIn,abi:weth,functionName:'balanceOf',args:[cfgS.account]}),c.readContract({address:cfgS.tokenIn,abi:weth,functionName:'allowance',args:[cfgS.account,cfgS.executor]}),c.readContract({address:cfgS.tokenOut,abi:usdc,functionName:'balanceOf',args:[cfgS.signers[1]]})]);
  const status=rec.intentId?Number(await c.readContract({address:cfgS.executor,abi:cfgS.artifacts.executor.abi,functionName:'status',args:[rec.intentId]})):undefined;setSt(p=>({...p,accountWeth,allowance,supplierUsdc,status}));},[cfgS,pc,rec.intentId]);
 useEffect(()=>{refresh().catch(()=>{});},[refresh]);
 const loadPlan=useCallback(async()=>{if(!rec.planHash)return setPv(null);try{setPv(await api<PlanView>(`/plans/${rec.planHash}`));}catch(e){setMsg(`Plan: ${(e as Error).message}`);}},[rec.planHash]);
 useEffect(()=>{loadPlan();},[loadPlan]);
 useEffect(()=>{if(rec.operationId)api<{status:string;txHash:Hex|null;detail:Record<string,unknown>}>(`/operations/${rec.operationId}`).then(setOp).catch(()=>{});},[rec.operationId,rec.settleTx]);

 const role=!cfgS||!connected?'none':connected===cfgS.owner.toLowerCase()?'owner':connected===cfgS.broadcaster.toLowerCase()?'broadcaster':connected===cfgS.signers[0].toLowerCase()?'treasury':isProtectedWallet(connected)?'protected':'other';
 async function run(label:string,need:'owner'|'broadcaster'|'treasury'|'any',fn:()=>Promise<void>){
  setMsg('');const e=eth();if(!e||!cfgS)return setMsg('MetaMask not found.');
  const [a]=await e.request({method:'eth_accounts'}) as string[];if(String(await e.request({method:'eth_chainId'}))!==SEPOLIA_CHAIN_HEX)return setMsg('Select Ethereum Sepolia. Nothing was requested.');
  const want=need==='owner'?cfgS.owner:need==='broadcaster'?cfgS.broadcaster:need==='treasury'?cfgS.signers[0]:null;
  if(want&&(a||'').toLowerCase()!==want.toLowerCase())return setMsg(`Select ${need==='owner'?'Caelivren Test (owner)':need==='broadcaster'?'Caelivren Broadcaster':'Caelivren Treasury'} ${want} in MetaMask. Nothing was requested.`);
  setBusy(label);try{await fn();await refresh();}catch(err){setMsg(`${label}: ${String((err as {shortMessage?:string}).shortMessage??(err as Error).message).slice(0,400)}`);}finally{setBusy('');}
 }
 /** Decodes the server-prepared settle calldata and checks it is settle() for exactly rec.planHash on this account. */
 const settleArgs=():readonly unknown[]|null=>{if(!rec.prepared||!rec.planHash||!exAbi||!cfgS)return null;try{const d=decodeFunctionData({abi:exAbi,data:rec.prepared});if(d.functionName!=='settle')return null;const p=(d.args as unknown[])[0] as SettlementPlan;
  if(hashPlan(p,11155111,cfgS.executor)!==rec.planHash.toLowerCase()||p.account.toLowerCase()!==cfgS.account.toLowerCase()||p.intentId!==rec.intentId)return null;return d.args as readonly unknown[];}catch{return null;}};
 const requests=(): Partial<Record<MetaRequest['id'],MetaRequest>>=>{if(!cfgS||!exAbi)return {};const r:Partial<Record<MetaRequest['id'],MetaRequest>>={};
  if(rec.hard)r.registerIntent=callRequest('registerIntent','Register the intent (immutable bounds)',cfgS.executor,exAbi,'registerIntent',[rec.hard],[`recipient ${rec.hard.recipient} (caelivren-supplier.eth)`,`tokenIn WETH, absolute max ${formatEther(rec.hard.absoluteMaxInput)} WETH`,`output floor ${formatUnits(rec.hard.outputs[0].minAmount,6)} USDC`,`fees ${rec.hard.fees.join(', ')} · pools ${rec.hard.pools.join(', ')}`,`deadline ${new Date(Number(rec.hard.deadline)*1000).toLocaleString()}`]);
  r.approve=callRequest('approve','Approve the executor for exactly the plan input',cfgS.tokenIn,weth as Abi,'approve',[cfgS.executor,SWAP.amountIn],[`WETH.approve(${cfgS.executor}, ${SWAP.amountIn} wei = ${formatEther(SWAP.amountIn)} WETH)`]);
  const st6=settleArgs();if(st6){const p=st6[0] as SettlementPlan;r.settle=callRequest('settle','Settle the approved plan',cfgS.executor,exAbi,'settle',st6,[`plan ${rec.planHash!.slice(0,18)}… (prepared by the server, decoded and re-hashed here)`,`${formatEther(p.amountIn)} WETH → ≥ ${formatUnits(p.minAmountOut,6)} USDC to ${p.recipient}`,`fee ${p.fee}, deadline ${new Date(Number(p.deadline)*1000).toLocaleTimeString()}`,`${(st6[3] as unknown[]).length} plan-bound consent(s) attached`]);}
  return r;};
 const sign=(id:'registerIntent'|'approve'|'settle')=>run(`Sign ${id}`,'owner',async()=>{const r=requests()[id];if(!r)throw new Error('Not ready.');
  if(id==='settle'){const f=await api<{ready:boolean;result:string;checkedBlock:bigint}>(`/plans/${rec.planHash}/preflight`,{method:'POST',body:{}});setPf(f);if(!f.ready)throw new Error(`Server preflight returned ${f.result}; not signing.`);}
  if(id==='registerIntent'){const n=await pc().readContract({address:cfgS!.executor,abi:exAbi!,functionName:'accountIntentNonce',args:[cfgS!.account]}) as bigint;save({intentId:intentIdFor(11155111,cfgS!.executor,cfgS!.account,n)});}
  const m=await signRequest(pc(),wallet(),cfg!,r);setSigned(p=>({...p,[id]:m}));setMsg(`Owner signed “${r.label}”. Switch to Caelivren Broadcaster to submit.`);});
 const submit=(id:'registerIntent'|'approve'|'settle',key:'intentTx'|'approveTx'|'settleTx')=>run(`Submit ${id}`,'broadcaster',async()=>{const r=requests()[id];const m=signed[id];if(!r||!m)throw new Error('Owner signature missing.');
  const h=await submitSigned(pc(),wallet(),cfg!,r,m);setSigned(p=>{const n={...p};delete n[id];return n;});
  if(id==='settle'&&rec.operationId){save({settleTx:h});await api(`/operations/${rec.operationId}/submitted`,{method:'POST',body:{txHash:h}}).catch(()=>{});}
  try{await confirmGoverned(pc(),cfg!,h,[regAbi!,exAbi!]);}catch(err){const used=(await pc().getTransaction({hash:h})).gas;throw new Error(`${h} did not complete (gas limit ${used}${used<OUTER_GAS_LIMIT?`, below ${OUTER_GAS_LIMIT}; untick Added protection and set the gas limit`:''}): ${String((err as Error).message).slice(0,160)}. Sign again before resubmitting.`);}
  save({[key]:h});
  if(id==='settle'&&rec.operationId){const o=await api<{status:string;txHash:Hex|null;detail:Record<string,unknown>}>(`/operations/${rec.operationId}`);setOp(o);setMsg(`Settlement operation ${o.status}.`);return;}
  setMsg(`${r.label}: confirmed.`);});

 if(!cfgS)return <section className="panel setup-panel"><div className="section-kicker">05 / GOVERNED UNISWAP SETTLEMENT</div><p>Loading…</p></section>;
 if(cfgS.error)return <section className="panel setup-panel"><div className="section-kicker">05 / GOVERNED UNISWAP SETTLEMENT</div><p className="notice">{cfgS.error}</p></section>;
 const funded=(st.accountWeth??0n)>=SWAP.amountIn;const approved=st.allowance===SWAP.amountIn;const settled=st.status===2;const busyAny=!!busy;
 const step=(n:string,title:string,ok:boolean,body:React.ReactNode)=><div className="setup-step"><div className="check-row"><strong>{ok?'✓':n} {title}</strong></div>{body}</div>;
 return <section className="panel setup-panel"><div className="section-kicker">05 / GOVERNED UNISWAP SETTLEMENT</div><h2>Pay the ENS-resolved supplier, within signed bounds.</h2>
  <p>Connected: <strong>{role}</strong> · account WETH {st.accountWeth===undefined?'—':formatEther(st.accountWeth)} · executor allowance {st.allowance===undefined?'—':formatEther(st.allowance)} · supplier USDC {st.supplierUsdc===undefined?'—':formatUnits(st.supplierUsdc,6)}{rec.intentId&&<> · intent status {['NONE','ACTIVE','SETTLED','CANCELLED'][st.status??0]}</>}</p>
  <div className="notice">Governed submissions: in MetaMask untick <strong>Added protection</strong>, set gas limit <code>{OUTER_GAS_LIMIT.toString()}</code>, max base fee <code>0.005</code>, priority <code>0.001</code>. Direct owner transfers: keep MetaMask&apos;s gas limit.</div>
  {step('1','Fund the governed account with 0.00015 WETH (owner)',funded,<div className="setup-actions">
   <button className="button compact" disabled={busyAny||role!=='owner'||funded} onClick={()=>run('Wrap ETH','owner',async()=>{const h=await wallet().writeContract({chain:sepolia,account:connected as Address,address:cfgS.tokenIn,abi:weth,functionName:'deposit',value:SWAP.amountIn});save({fundDepositTx:h});await pc().waitForTransactionReceipt({hash:h});})}>Wrap {formatEther(SWAP.amountIn)} ETH → WETH</button>{tx(rec.fundDepositTx)}
   <button className="button compact" disabled={busyAny||role!=='owner'||funded} onClick={()=>run('Transfer WETH','owner',async()=>{const h=await wallet().writeContract({chain:sepolia,account:connected as Address,address:cfgS.tokenIn,abi:weth,functionName:'transfer',args:[cfgS.account,SWAP.amountIn]});save({fundTransferTx:h});await pc().waitForTransactionReceipt({hash:h});})}>Send WETH to the account</button>{tx(rec.fundTransferTx)}</div>)}
  {step('2','Register the intent: immutable bounds',!!rec.intentTx&&(st.status??0)>=1,<>
   {!rec.hard&&<div className="setup-actions"><button className="button compact" disabled={busyAny} onClick={()=>run('Prepare intent','any',async()=>{const c=pc();const b=await c.getBlock();const s=ENS_NAMES[1];const r=await resolveProvider(c as never,s.name,{addr:s.addr,endpointRequired:true},b.number!);
    if(r.status!=='OK')throw new Error(`${s.name} did not resolve cleanly (${r.status}); recipient not set.`);setSt(p=>({...p,ens:`${s.name} → ${r.addr} at block ${r.block}`}));
    const pf=await pools(c,cfgS.uniswapFactory,cfgS.tokenIn,cfgS.tokenOut,b.number!);save({hard:buildHard(cfgS.account,r.addr!,cfgS.tokenIn,cfgS.tokenOut,pf,b.timestamp)});})}>Resolve supplier and prepare bounds</button></div>}
   {st.ens&&<p className="muted">{st.ens}</p>}
   {rec.hard&&<ul className="setup-list">{requests().registerIntent?.summary.map(x=><li key={x}><code>{x}</code></li>)}</ul>}
   {rec.hard&&!rec.intentTx&&<div className="setup-actions"><button className="button compact" disabled={busyAny||role!=='owner'} onClick={()=>sign('registerIntent')}>{signed.registerIntent?'✓ Signed — re-sign':'Sign as owner'}</button><button className="button compact primary" disabled={busyAny||role!=='broadcaster'||!signed.registerIntent} onClick={()=>submit('registerIntent','intentTx')}>Submit as broadcaster</button></div>}{tx(rec.intentTx)}</>)}
  {step('3','Approve the executor for exactly the plan input',approved||settled,<>
   <ul className="setup-list">{requests().approve?.summary.map(x=><li key={x}><code>{x}</code></li>)}</ul>
   {!approved&&!settled&&<div className="setup-actions"><button className="button compact" disabled={busyAny||role!=='owner'||!rec.intentTx||!funded} onClick={()=>sign('approve')}>{signed.approve?'✓ Signed — re-sign':'Sign as owner'}</button><button className="button compact primary" disabled={busyAny||role!=='broadcaster'||!signed.approve} onClick={()=>submit('approve','approveTx')}>Submit as broadcaster</button></div>}{tx(rec.approveTx)}</>)}
  {step('4','Server discovery: ENS manifest, pinned quotes, solver',!!rec.planHash,<>
   {!settled&&<div className="setup-actions"><button className="button compact" disabled={busyAny||!approved||!rec.intentId} onClick={()=>run('Discover','any',async()=>{
    const r=await api<Discovery>(`/intents/${rec.intentId}/discover`,{method:'POST',body:{supplierName:ENS_NAMES[1].name}});setDisc(r);
    if(!r.selectedPlanHash)throw new Error('No eligible plan (output floor or bounds not met). Nothing to sign.');
    save({planHash:r.selectedPlanHash,snapshotId:r.snapshotId,settleKey:undefined,operationId:undefined,prepared:undefined});setPf(null);setOp(null);})}>{rec.planHash?'Rediscover (needs new consent)':'Discover plans'}</button></div>}
   {disc&&<p className="muted">Snapshot {disc.snapshotId.slice(0,8)} at block {disc.sourceBlock.toString()} · manifest <code>{disc.manifest.url}</code> digest <code>{disc.manifest.digest.slice(0,12)}…</code> · fees in universe {disc.manifest.universe.fees.join(', ')}{disc.manifest.universe.excluded.length?` · excluded: ${disc.manifest.universe.excluded.join('; ')}`:''}</p>}
   {disc&&<table className="setup-table"><thead><tr><th>Candidate</th><th>Quoted USDC</th><th>Min USDC</th><th>Consent needed</th><th>Status</th></tr></thead><tbody>{disc.plans.map(c=><tr key={c.planHash}><td>{c.title}</td><td>{formatUnits(c.quotedAmountOut,6)}</td><td>{formatUnits(c.minAmountOut,6)}</td><td>{c.required.map(x=>KIND_LABEL[x.kind]).join(' + ')||'none'}</td><td>{c.paretoStatus}{c.hardRejections.length?` (${c.hardRejections.join(', ')})`:''}{c.planHash===disc.selectedPlanHash?' · selected':''}</td></tr>)}</tbody></table>}
   {pv&&<p className="muted">Selected plan <code>{pv.planHash.slice(0,18)}…</code> · {pv.title} · status {pv.status} · deadline {new Date(Number(pv.plan.deadline)*1000).toLocaleTimeString()}</p>}</>)}
  {step('5','Each authority signs its exact plan-bound consent in its own wallet',!!pv&&pv.requirements.every(x=>x.consent),<>
   {pv&&pv.requirements.length===0&&<p className="muted">This plan needs no exception.</p>}
   {pv&&pv.requirements.length>0&&<ul className="setup-list">{pv.requirements.map(x=><li key={x.index}><code>{KIND_LABEL[x.atom.kind]} · {x.atom.authority} · {x.consent?`✓ ${x.consentStatus==='CONSUMED'?'used in settlement':'stored'} ${x.consent.slice(0,10)}…`:'waiting'}</code></li>)}</ul>}
   {pv&&<div className="setup-actions"><a className="button compact" href={`/consent/${pv.planHash}`} target="_blank" rel="noreferrer">Open consent page ↗</a><button className="button compact" disabled={busyAny} onClick={()=>{navigator.clipboard?.writeText(`${location.origin}/consent/${pv.planHash}`);setMsg('Consent link copied. Open it where the authority\'s wallet is.');}}>Copy link</button><button className="button compact" disabled={busyAny} onClick={()=>loadPlan()}>Refresh consent status</button></div>}
   <p className="muted">The authority reviews the whole plan and signs only its own exception. The server checks the signature against the enrolled on-chain signer before storing it.</p></>)}
  {step('6','Settle through the governed account',settled,<>
   {!settled&&pv&&<div className="setup-actions"><button className="button compact" disabled={busyAny} onClick={()=>run('Preflight','any',async()=>{setPf(await api(`/plans/${rec.planHash}/preflight`,{method:'POST',body:{}}));})}>Preflight (eth_call settle)</button>
    <button className="button compact" disabled={busyAny||!pf?.ready||!!rec.prepared} onClick={()=>run('Prepare settlement','any',async()=>{const key=rec.settleKey??crypto.randomUUID();save({settleKey:key});
     const prep=await api<{operationId:string;calldata:Hex;target:Address;account:Address}>(`/plans/${rec.planHash}/settle`,{method:'POST',body:{},idempotencyKey:key});
     if(prep.target.toLowerCase()!==cfgS.executor.toLowerCase()||prep.account.toLowerCase()!==cfgS.account.toLowerCase())throw new Error('Prepared call targets an unexpected contract or account. Stop.');
     save({operationId:prep.operationId,prepared:prep.calldata});})}>Prepare exact settle call</button></div>}
   {pf&&<p className="muted">Preflight at block {pf.checkedBlock.toString()}: <code>{pf.result}</code>{pf.ready?' (ready)':''}</p>}
   {rec.prepared&&!settleArgs()&&<p className="notice">The prepared calldata does not decode to settle() for this plan. Do not sign; rediscover.</p>}
   <ul className="setup-list">{requests().settle?.summary.map(x=><li key={x}><code>{x}</code></li>)}</ul>
   {!settled&&<div className="setup-actions"><button className="button compact" disabled={busyAny||role!=='owner'||!requests().settle} onClick={()=>sign('settle')}>{signed.settle?'✓ Signed — re-sign':'Sign as owner'}</button><button className="button compact primary" disabled={busyAny||role!=='broadcaster'||!signed.settle} onClick={()=>submit('settle','settleTx')}>Submit as broadcaster</button></div>}{tx(rec.settleTx)}
   {op&&<p className="muted">Operation <code>{rec.operationId?.slice(0,8)}</code>: <strong>{op.status}</strong>{op.detail?.amountOut!==undefined?` · ${formatUnits(BigInt(String(op.detail.amountOut)),6)} USDC to ${String(op.detail.recipient)}`:''}</p>}
   {rec.intentId&&<p className="muted"><a href={`/intents/${rec.intentId}`} target="_blank" rel="noreferrer">Intent lifecycle and audit ↗</a></p>}</>)}
  {settled&&rec.settleTx&&<div className="setup-actions"><span className="muted">This intent is settled and cannot settle again. A new run needs a new intent, new funding/approval, a fresh quote and a new Treasury consent (all new Sepolia writes).</span><button className="button compact" disabled={busyAny} onClick={()=>{const h=JSON.parse(localStorage.getItem(KEY+'.history')||'[]');h.push(localStorage.getItem(KEY));localStorage.setItem(KEY+'.history',JSON.stringify(h));localStorage.removeItem(KEY);setRec({});setSigned({});setMsg('Previous run archived in this browser. The settled intent stays on Sepolia.');}}>Start a new intent</button></div>}
  {busy&&<p className="notice">{busy}… confirm in MetaMask.</p>}{msg&&<p className="notice">{msg}</p>}
 </section>;
}
