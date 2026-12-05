'use client';
/**
 * Governed swap panel (P3). Funds the governed account, registers an intent, approves the executor for exactly the
 * plan input, builds a fresh deterministic plan, collects the Treasury's plan-bound consent, checks refusals by eth_call,
 * then settles through an owner-signed, broadcaster-submitted meta-transaction. Every write is a MetaMask request.
 * Public data (addresses, hashes, plan fields, the single-use consent signature) is kept in localStorage.
 */
import {useCallback,useEffect,useState} from 'react';
import {createPublicClient,createWalletClient,custom,formatEther,formatUnits,parseAbi,recoverTypedDataAddress,type Abi,type Address,type Hex,type PublicClient,type WalletClient} from 'viem';
import {sepolia} from 'viem/chains';
import type {MetaTransaction} from '@bloxchain/sdk';
import {callRequest,signRequest,submitSigned,confirmGoverned,OUTER_GAS_LIMIT,type SetupConfig,type MetaRequest} from '@/src/setup/governed';
import {readPolicies,pools,buildHard,intentIdFor,candidates,select,deltaFor,simulateSettle,SWAP} from '@/src/swap/live';
import {domain,hashPlan,policyId} from '@/src/protocol/hashes';
import {signingTypes} from '@/src/protocol/signing-types';
import type {ConsentDelta,EvaluatedCandidate,HardConstraints} from '@/src/protocol/types';
import {resolveProvider} from '@/src/ens/resolve';
import {ENS_NAMES} from '@/src/ens/config';
import {isProtectedWallet,SEPOLIA_CHAIN_HEX,type Provider} from '@/src/wallet/testnet';

type Served={account:Address;owner:Address;broadcaster:Address;signers:[Address,Address,Address];tokenIn:Address;tokenOut:Address;guardDefinitions:Address;rbacDefinitions:Address;uniswapFactory:Address;uniswapRouter:Address;uniswapQuoter:Address;registry:Address;executor:Address;artifacts:{registry:{abi:Abi};executor:{abi:Abi}};error?:string};
type Rec={fundDepositTx?:Hex;fundTransferTx?:Hex;hard?:HardConstraints;intentId?:Hex;intentTx?:Hex;approveTx?:Hex;chosen?:EvaluatedCandidate;evaluated?:EvaluatedCandidate[];delta?:ConsentDelta;deltaSig?:Hex;refusals?:Record<string,string>;settleTx?:Hex};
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

 const role=!cfgS||!connected?'none':connected===cfgS.owner.toLowerCase()?'owner':connected===cfgS.broadcaster.toLowerCase()?'broadcaster':connected===cfgS.signers[0].toLowerCase()?'treasury':isProtectedWallet(connected)?'protected':'other';
 async function run(label:string,need:'owner'|'broadcaster'|'treasury'|'any',fn:()=>Promise<void>){
  setMsg('');const e=eth();if(!e||!cfgS)return setMsg('MetaMask not found.');
  const [a]=await e.request({method:'eth_accounts'}) as string[];if(String(await e.request({method:'eth_chainId'}))!==SEPOLIA_CHAIN_HEX)return setMsg('Select Ethereum Sepolia. Nothing was requested.');
  const want=need==='owner'?cfgS.owner:need==='broadcaster'?cfgS.broadcaster:need==='treasury'?cfgS.signers[0]:null;
  if(want&&(a||'').toLowerCase()!==want.toLowerCase())return setMsg(`Select ${need==='owner'?'Caelivren Test (owner)':need==='broadcaster'?'Caelivren Broadcaster':'Caelivren Treasury'} ${want} in MetaMask. Nothing was requested.`);
  setBusy(label);try{await fn();await refresh();}catch(err){setMsg(`${label}: ${String((err as {shortMessage?:string}).shortMessage??(err as Error).message).slice(0,400)}`);}finally{setBusy('');}
 }
 const refs=()=>[1,2,3].map(d=>({policyId:policyId(cfgS!.account,d),version:1n}));
 const requests=(): Partial<Record<MetaRequest['id'],MetaRequest>>=>{if(!cfgS||!exAbi)return {};const r:Partial<Record<MetaRequest['id'],MetaRequest>>={};
  if(rec.hard)r.registerIntent=callRequest('registerIntent','Register the intent (immutable bounds)',cfgS.executor,exAbi,'registerIntent',[rec.hard],[`recipient ${rec.hard.recipient} (caelivren-supplier.eth)`,`tokenIn WETH, absolute max ${formatEther(rec.hard.absoluteMaxInput)} WETH`,`output floor ${formatUnits(rec.hard.outputs[0].minAmount,6)} USDC`,`fees ${rec.hard.fees.join(', ')} · pools ${rec.hard.pools.join(', ')}`,`deadline ${new Date(Number(rec.hard.deadline)*1000).toLocaleString()}`]);
  r.approve=callRequest('approve','Approve the executor for exactly the plan input',cfgS.tokenIn,weth as Abi,'approve',[cfgS.executor,SWAP.amountIn],[`WETH.approve(${cfgS.executor}, ${SWAP.amountIn} wei = ${formatEther(SWAP.amountIn)} WETH)`]);
  if(rec.chosen&&rec.delta&&rec.deltaSig)r.settle=callRequest('settle','Settle the approved plan',cfgS.executor,exAbi,'settle',[rec.chosen.plan,refs(),rec.chosen.quote,[{delta:rec.delta,signature:rec.deltaSig}]],[`plan ${hashPlan(rec.chosen.plan,11155111,cfgS.executor).slice(0,18)}…`,`${formatEther(rec.chosen.plan.amountIn)} WETH → ≥ ${formatUnits(rec.chosen.plan.minAmountOut,6)} USDC to ${rec.chosen.plan.recipient}`,`fee ${rec.chosen.plan.fee}, deadline ${new Date(Number(rec.chosen.plan.deadline)*1000).toLocaleTimeString()}`,'1 Treasury consent attached']);
  return r;};
 const sign=(id:'registerIntent'|'approve'|'settle')=>run(`Sign ${id}`,'owner',async()=>{const r=requests()[id];if(!r)throw new Error('Not ready.');
  if(id==='settle'){const s=await simulateSettle(pc(),cfgS!.executor,exAbi!,cfgS!.account,[rec.chosen!.plan,refs(),rec.chosen!.quote,[{delta:rec.delta!,signature:rec.deltaSig!}]]);if(s!=='OK')throw new Error(`Settle simulation returned ${s}; not signing.`);}
  if(id==='registerIntent'){const n=await pc().readContract({address:cfgS!.executor,abi:exAbi!,functionName:'accountIntentNonce',args:[cfgS!.account]}) as bigint;save({intentId:intentIdFor(11155111,cfgS!.executor,cfgS!.account,n)});}
  const m=await signRequest(pc(),wallet(),cfg!,r);setSigned(p=>({...p,[id]:m}));setMsg(`Owner signed “${r.label}”. Switch to Caelivren Broadcaster to submit.`);});
 const submit=(id:'registerIntent'|'approve'|'settle',key:'intentTx'|'approveTx'|'settleTx')=>run(`Submit ${id}`,'broadcaster',async()=>{const r=requests()[id];const m=signed[id];if(!r||!m)throw new Error('Owner signature missing.');
  const h=await submitSigned(pc(),wallet(),cfg!,r,m);setSigned(p=>{const n={...p};delete n[id];return n;});
  try{await confirmGoverned(pc(),cfg!,h,[regAbi!,exAbi!]);}catch(err){const used=(await pc().getTransaction({hash:h})).gas;throw new Error(`${h} did not complete (gas limit ${used}${used<OUTER_GAS_LIMIT?`, below ${OUTER_GAS_LIMIT}; untick Added protection and set the gas limit`:''}): ${String((err as Error).message).slice(0,160)}. Sign again before resubmitting.`);}
  save({[key]:h});setMsg(`${r.label}: confirmed.`);});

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
  {step('4','Fresh quote, candidates and selected plan',!!rec.chosen,<>
   {!settled&&<div className="setup-actions"><button className="button compact" disabled={busyAny||!approved||!rec.intentId||!rec.hard} onClick={()=>run('Quote','any',async()=>{const c=pc();const b=await c.getBlock();const {policies,root}=await readPolicies(c,cfgS.registry,regAbi!,cfgS.account,b.number!);const pf=await pools(c,cfgS.uniswapFactory,cfgS.tokenIn,cfgS.tokenOut,b.number!);
    const {evaluated}=await candidates(c,{chainId:11155111,executor:cfgS.executor,router:cfgS.uniswapRouter,quoter:cfgS.uniswapQuoter,intentId:rec.intentId!,hard:rec.hard!,policies,root,poolByFee:pf,tokenOut:cfgS.tokenOut});const chosen=select(evaluated);if(!chosen)throw new Error('No eligible candidate (output floor or bounds not met). Nothing to sign.');
    const onchain=await c.readContract({address:cfgS.executor,abi:exAbi!,functionName:'preview',args:[chosen.plan,refs(),chosen.quote]}) as {kind:number;authority:Address;newValue:bigint}[];
    if(onchain.length!==chosen.required.length||onchain.some((a,i)=>a.kind!==chosen.required[i].kind||a.authority.toLowerCase()!==chosen.required[i].authority.toLowerCase()||a.newValue!==chosen.required[i].newValue))throw new Error('On-chain preview disagrees with the solver. Stop.');
    save({evaluated,chosen,delta:undefined,deltaSig:undefined,refusals:undefined});})}>{rec.chosen?'Re-quote (invalidates consent)':'Quote and plan'}</button></div>}
   {rec.evaluated&&<table className="setup-table"><thead><tr><th>Candidate</th><th>Quoted USDC</th><th>Min USDC</th><th>Consent needed</th><th>Status</th></tr></thead><tbody>{rec.evaluated.map(c=><tr key={c.id}><td>{c.title}</td><td>{formatUnits(c.quote.quotedAmountOut,6)}</td><td>{formatUnits(c.plan.minAmountOut,6)}</td><td>{c.required.map(r=>['','Treasury: max input','Supplier: accept asset','Security: pool fee'][r.kind]).join(' + ')||'none'}</td><td>{c.paretoStatus}{c.hardRejections.length?` (${c.hardRejections.join(', ')})`:''}{c.id===rec.chosen?.id?' · selected':''}</td></tr>)}</tbody></table>}
   {rec.chosen&&<p className="muted">Plan deadline {new Date(Number(rec.chosen.plan.deadline)*1000).toLocaleTimeString()} · quote block {rec.chosen.quote.blockNumber.toString()} · plan hash <code>{hashPlan(rec.chosen.plan,11155111,cfgS.executor).slice(0,18)}…</code></p>}</>)}
  {step('5','Treasury signs the exact plan-bound consent',!!rec.deltaSig,<>
   {rec.chosen&&rec.chosen.required.length===1&&<ul className="setup-list"><li><code>Treasury max input {formatEther(rec.chosen.required[0].oldValue)} → {formatEther(rec.chosen.required[0].newValue)} WETH, this plan only, valid ≤ 14 min, single-use nonce</code></li></ul>}
   {rec.chosen&&!rec.deltaSig&&<div className="setup-actions"><button className="button compact primary" disabled={busyAny||role!=='treasury'||rec.chosen.required.length!==1} onClick={()=>run('Treasury consent','treasury',async()=>{const c=pc();const now=(await c.getBlock()).timestamp;const nonce=BigInt(Date.now());
    const d=deltaFor(rec.chosen!.required[0],rec.chosen!.plan,11155111,cfgS.executor,now,nonce);
    const sig=await wallet().signTypedData({account:connected as Address,domain:domain(11155111,cfgS.executor),types:{ConsentDelta:signingTypes.ConsentDelta},primaryType:'ConsentDelta',message:d});
    const who=await recoverTypedDataAddress({domain:domain(11155111,cfgS.executor),types:{ConsentDelta:signingTypes.ConsentDelta},primaryType:'ConsentDelta',message:d,signature:sig});if(who.toLowerCase()!==cfgS.signers[0].toLowerCase())throw new Error('Signature does not recover to the Treasury signer.');
    const ex=cfgS.executor,args=(p:typeof rec.chosen.plan,ds:unknown[])=>[p,refs(),rec.chosen!.quote,ds];
    const refusals={noConsent:await simulateSettle(c,ex,exAbi!,cfgS.account,args(rec.chosen!.plan,[])),otherPlanSameConsent:await simulateSettle(c,ex,exAbi!,cfgS.account,args({...rec.chosen!.plan,planNonce:('0x'+'11'.repeat(32)) as Hex},[{delta:d,signature:sig}])),widenedConsent:await simulateSettle(c,ex,exAbi!,cfgS.account,args(rec.chosen!.plan,[{delta:{...d,newValue:d.newValue+1n},signature:sig}])),exactPlan:await simulateSettle(c,ex,exAbi!,cfgS.account,args(rec.chosen!.plan,[{delta:d,signature:sig}]))};
    save({delta:d,deltaSig:sig,refusals});})}>Sign consent as Treasury</button></div>}
   {rec.refusals&&<p className="muted">eth_call checks: no consent → <code>{rec.refusals.noConsent}</code> · different plan, same consent → <code>{rec.refusals.otherPlanSameConsent}</code> · widened consent → <code>{rec.refusals.widenedConsent}</code> · exact plan → <code>{rec.refusals.exactPlan}</code></p>}</>)}
  {step('6','Settle through the governed account',settled,<>
   <ul className="setup-list">{requests().settle?.summary.map(x=><li key={x}><code>{x}</code></li>)}</ul>
   {!settled&&<div className="setup-actions"><button className="button compact" disabled={busyAny||role!=='owner'||!rec.deltaSig||rec.refusals?.exactPlan!=='OK'} onClick={()=>sign('settle')}>{signed.settle?'✓ Signed — re-sign':'Sign as owner'}</button><button className="button compact primary" disabled={busyAny||role!=='broadcaster'||!signed.settle} onClick={()=>submit('settle','settleTx')}>Submit as broadcaster</button></div>}{tx(rec.settleTx)}</>)}
  {settled&&rec.settleTx&&<div className="setup-actions"><span className="muted">This intent is settled and cannot settle again. A new run needs a new intent, new funding/approval, a fresh quote and a new Treasury consent (all new Sepolia writes).</span><button className="button compact" disabled={busyAny} onClick={()=>{const h=JSON.parse(localStorage.getItem(KEY+'.history')||'[]');h.push(localStorage.getItem(KEY));localStorage.setItem(KEY+'.history',JSON.stringify(h));localStorage.removeItem(KEY);setRec({});setSigned({});setMsg('Previous run archived in this browser. The settled intent stays on Sepolia.');}}>Start a new intent</button></div>}
  {busy&&<p className="notice">{busy}… confirm in MetaMask.</p>}{msg&&<p className="notice">{msg}</p>}
 </section>;
}
