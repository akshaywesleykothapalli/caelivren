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
import {createPublicClient,createWalletClient,custom,http,decodeFunctionData,formatEther,formatUnits,parseAbi,parseEther,type Abi,type Address,type Hex,type PublicClient,type WalletClient} from 'viem';
import {sepolia} from 'viem/chains';
import type {MetaTransaction} from '@bloxchain/sdk';
import {callRequest,signRequest,submitSigned,confirmGoverned,cancelDefs,guardRequest,roleRequest,type SetupConfig,type MetaRequest} from '@/src/setup/governed';
import {readCancelState,assertCancelStep,type CancelState} from '@/src/setup/cancel-state';
import {pools,buildHard,intentIdFor,SWAP} from '@/src/swap/live';
import {hashPlan} from '@/src/protocol/hashes';
import type {HardConstraints,RequiredAtom,SettlementPlan} from '@/src/protocol/types';
import {api,KIND_LABEL} from '@/src/client/api';
import type {PlanView} from './ConsentReview';
import {resolveProvider} from '@/src/ens/resolve';
import {ENS_NAMES} from '@/src/ens/config';
import {DEFAULT_BOUNDS,parseBounds,type BoundsInput} from '@/src/protocol/payment-bounds';
import {parseHandoff,parseLanguageIntent,type HandoffDraft,type LanguageDraft} from '@/src/protocol/intent-language';
import {publicSepolia} from '@/src/client/public-sepolia';
import {isProtectedWallet,SEPOLIA_CHAIN_HEX,type Provider} from '@/src/wallet/testnet';

type Served={account:Address;owner:Address;broadcaster:Address;signers:[Address,Address,Address];tokenIn:Address;tokenOut:Address;guardDefinitions:Address;rbacDefinitions:Address;uniswapFactory:Address;uniswapRouter:Address;uniswapQuoter:Address;registry:Address;executor:Address;artifacts:{registry:{abi:Abi};executor:{abi:Abi}};error?:string};
type Rec={supplierName?:string;bounds?:BoundsInput;proposal?:LanguageDraft;advice?:HandoffDraft;fundDepositTx?:Hex;fundTransferTx?:Hex;hard?:HardConstraints;intentId?:Hex;intentTx?:Hex;approveTx?:Hex;planHash?:Hex;snapshotId?:string;settleKey?:string;operationId?:string;prepared?:Hex;settleTx?:Hex;cancelGuardTx?:Hex;cancelRoleTx?:Hex;cancelKey?:string;cancelOpId?:string;cancelPrepared?:Hex;cancelTx?:Hex};
type Summary={planHash:Hex;title:string;fee:number;quotedAmountOut:bigint;minAmountOut:bigint;paretoStatus:string;hardRejections:string[];required:RequiredAtom[]};
type Discovery={snapshotId:string;sourceBlock:bigint;selectedPlanHash:Hex|null;plans:Summary[];manifest:{url:string;digest:Hex;universe:{fees:number[];excluded:string[]}};ens:{block:string|null}};
const DEFAULT_KEY='caelivren.governedSwap.v1';
const enc=(v:unknown)=>JSON.stringify(v,(_k,x)=>typeof x==='bigint'?{$b:x.toString()}:x);
const dec=(s:string)=>JSON.parse(s,(_k,x)=>x&&typeof x==='object'&&'$b' in x?BigInt(x.$b):x);
const weth=parseAbi(['function deposit() payable','function transfer(address,uint256) returns(bool)','function approve(address,uint256) returns(bool)','function balanceOf(address) view returns(uint256)','function allowance(address,address) view returns(uint256)']);
const usdc=parseAbi(['function balanceOf(address) view returns(uint256)']);
const tx=(h?:string)=>h?<a href={`https://sepolia.etherscan.io/tx/${h}`} target="_blank" rel="noreferrer">{h.slice(0,10)}…{h.slice(-6)} ↗</a>:null;

export default function GovernedSwap(){
 const [scope,setScope]=useState('');const [candidate,setCandidate]=useState('');const [status,setStatus]=useState('');const [checking,setChecking]=useState(false);
 return <><section className="panel"><h3>Choose an enrolled treasury</h3><p>Verify a Sepolia account before opening its separate payment workspace. Switching discards in-memory signatures; registered intents remain on-chain.</p><label>Governed account address<input value={candidate} onChange={e=>setCandidate(e.target.value)} placeholder="0x…"/></label><button className="button" disabled={checking||!candidate.trim()} onClick={async()=>{setChecking(true);try{const r=await fetch('/api/setup/swap-config?account='+encodeURIComponent(candidate.trim()));const j=await r.json();if(!r.ok||j.error)throw Error(j.error||'Verification failed');setScope(j.account);setStatus('Verified treasury at block '+j.verifiedBlock);}catch(e){setStatus((e as Error).message);}finally{setChecking(false);}}}>Verify and switch</button><button className="button" disabled={checking} onClick={()=>{setScope('');setStatus('Default treasury selected.');}}>Default treasury</button><p role="status">{status}</p></section><ScopedSwap key={scope||'default'} scope={scope}/></>;
}
function ScopedSwap({scope}:{scope:string}){
 const KEY=!scope||scope.toLowerCase()==='0xd23036ce512d177d03268aea8d35e1202b98494b'?DEFAULT_KEY:DEFAULT_KEY+'.'+scope.toLowerCase();
 const [supplierName,setSupplierName]=useState(ENS_NAMES[1].name as string);
 const eth=()=>(window as unknown as {ethereum?:Provider}).ethereum;
 const [cfgS,setCfgS]=useState<Served|null>(null);const [rec,setRec]=useState<Rec>({});const [connected,setConnected]=useState('');
 const [signed,setSigned]=useState<Partial<Record<MetaRequest['id'],MetaTransaction>>>({});
 const [st,setSt]=useState<{accountWeth?:bigint;allowance?:bigint;status?:number;supplierUsdc?:bigint;ens?:string}>({});
 const [busy,setBusy]=useState('');const [msg,setMsg]=useState('');const [boundsInput,setBoundsInput]=useState<BoundsInput>(DEFAULT_BOUNDS);const [proposalText,setProposalText]=useState('');const [proposalReview,setProposalReview]=useState<{draft:LanguageDraft;advice?:HandoffDraft}|null>(null);
 const [cancelPerm,setCancelPerm]=useState<CancelState|null>(null);const [cancelOp,setCancelOp]=useState<string>('');
 const [disc,setDisc]=useState<Discovery|null>(null);const [pv,setPv]=useState<PlanView|null>(null);const [pf,setPf]=useState<{ready:boolean;result:string;checkedBlock:bigint}|null>(null);const [op,setOp]=useState<{status:string;txHash:Hex|null;detail:Record<string,unknown>}|null>(null);
 useEffect(()=>{fetch('/api/setup/swap-config'+(scope?'?account='+encodeURIComponent(scope):'')).then(r=>r.json()).then(setCfgS).catch(()=>setMsg('Swap configuration unavailable.'));try{const s=localStorage.getItem(KEY);if(s){const loaded=dec(s) as Rec;setRec(loaded);if(loaded.bounds)setBoundsInput(loaded.bounds);if(loaded.supplierName)setSupplierName(loaded.supplierName);}}catch{}},[]);
 useEffect(()=>{const e=eth();if(!e?.on)return;const acc=(a:unknown)=>setConnected(((a as string[])[0]||'').toLowerCase());e.on('accountsChanged',acc);e.request({method:'eth_accounts'}).then(a=>acc(a)).catch(()=>{});return()=>{e.removeListener?.('accountsChanged',acc);};},[]);
 const save=(p:Rec)=>setRec(prev=>{const n={...prev,...p};localStorage.setItem(KEY,enc(n));return n;});
 const pc=useCallback(()=>createPublicClient({chain:sepolia,transport:eth()?custom(eth()!):http()}) as PublicClient,[]);
 const wallet=useCallback(():WalletClient=>createWalletClient({chain:sepolia,transport:custom(eth()!),account:connected as Address}),[connected]);
 let requestedAmount:bigint=SWAP.amountIn,proposalInvalid=false;try{if(rec.proposal){const checked=parseLanguageIntent(`Pay ${rec.proposal.amount} WETH to ${rec.proposal.supplier} with ${rec.proposal.goal==='highest-output'?'highest output':'fewest authorities'}`,rec.proposal.supplier);if(checked.goal!==rec.proposal.goal||rec.proposal.chainId!==11155111||rec.proposal.tokenIn!=='WETH'||rec.proposal.tokenOut!=='USDC')throw Error();requestedAmount=parseEther(checked.amount);}}catch{proposalInvalid=true;}
 const cfg:SetupConfig|null=cfgS&&!cfgS.error?{chain:sepolia,account:cfgS.account,owner:cfgS.owner,broadcaster:cfgS.broadcaster,guardDefinitions:cfgS.guardDefinitions,rbacDefinitions:cfgS.rbacDefinitions,uniswapFactory:cfgS.uniswapFactory,uniswapRouter:cfgS.uniswapRouter,tokenIn:cfgS.tokenIn,tokenOut:cfgS.tokenOut,signers:cfgS.signers}:null;
 const exAbi=cfgS?.artifacts.executor.abi,regAbi=cfgS?.artifacts.registry.abi;
 const refresh=useCallback(async()=>{setCancelPerm(null);if(!cfgS||cfgS.error)return;const c=publicSepolia();if(await c.getChainId()!==11155111)throw Error('RPC network mismatch');
  const [accountWeth,allowance,supplierUsdc]=await Promise.all([c.readContract({address:cfgS.tokenIn,abi:weth,functionName:'balanceOf',args:[cfgS.account]}),c.readContract({address:cfgS.tokenIn,abi:weth,functionName:'allowance',args:[cfgS.account,cfgS.executor]}),c.readContract({address:cfgS.tokenOut,abi:usdc,functionName:'balanceOf',args:[cfgS.signers[1]]})]);
  const status=rec.intentId?Number(await c.readContract({address:cfgS.executor,abi:cfgS.artifacts.executor.abi,functionName:'status',args:[rec.intentId]})):undefined;setSt(p=>({...p,accountWeth,allowance,supplierUsdc,status}));
  // FR-14: is ConsentExecutor.cancelIntent registered and granted (OWNER sign, BROADCASTER execute)?
  try{const sel=cancelDefs({registry:cfgS.registry,executor:cfgS.executor},cfgS.artifacts.executor.abi)[0].selector;
   setCancelPerm(await readCancelState(c,cfgS.account,cfgS.owner,cfgS.executor,sel));}catch{setCancelPerm(null);}
 },[cfgS,pc,rec.intentId]);
 useEffect(()=>{refresh().catch(e=>setMsg('Live state read failed: '+String((e as Error).message).split('\n')[0]));},[refresh]);
 const loadPlan=useCallback(async()=>{if(!rec.planHash)return setPv(null);try{setPv(await api<PlanView>(`/plans/${rec.planHash}`));}catch(e){setMsg(`Plan: ${(e as Error).message}`);}},[rec.planHash]);
 useEffect(()=>{loadPlan();},[loadPlan]);
 useEffect(()=>{if(rec.cancelOpId)api<{status:string}>(`/operations/${rec.cancelOpId}`).then(o=>setCancelOp(o.status)).catch(()=>{});},[rec.cancelOpId,rec.cancelTx]);
 useEffect(()=>{if(rec.operationId)api<{status:string;txHash:Hex|null;detail:Record<string,unknown>}>(`/operations/${rec.operationId}`).then(setOp).catch(()=>{});},[rec.operationId,rec.settleTx]);

 const role=!cfgS||!connected?'none':connected===cfgS.owner.toLowerCase()?'owner':connected===cfgS.broadcaster.toLowerCase()?'broadcaster':connected===cfgS.signers[0].toLowerCase()?'treasury':isProtectedWallet(connected)?'protected':'other';
 async function run(label:string,need:'owner'|'broadcaster'|'treasury'|'any'|'read',fn:()=>Promise<void>){
  setMsg('');if(!cfgS)return setMsg('Swap configuration unavailable.');if(cfgS.error)return setMsg(cfgS.error);if(rec.hard&&rec.hard.account.toLowerCase()!==cfgS.account.toLowerCase())return setMsg('Stored intent belongs to another treasury. Stop.');if(proposalInvalid)return setMsg('Stored payment proposal is invalid. Review a clean proposal before continuing.');if(need==='read'){setBusy(label);try{await fn();await refresh();}catch(err){setMsg(label+': '+String((err as Error).message).slice(0,400));}finally{setBusy('');}return;}const e=eth();if(!e)return setMsg('MetaMask not found.');
  const [a]=await e.request({method:'eth_accounts'}) as string[];if(String(await e.request({method:'eth_chainId'}))!==SEPOLIA_CHAIN_HEX)return setMsg('Select Ethereum Sepolia. Nothing was requested.');
  const want=need==='owner'?cfgS.owner:need==='broadcaster'?cfgS.broadcaster:need==='treasury'?cfgS.signers[0]:null;
  if(want&&(a||'').toLowerCase()!==want.toLowerCase())return setMsg(`Select ${need==='owner'?'Caelivren Test (owner)':need==='broadcaster'?'Caelivren Broadcaster':'Caelivren Treasury'} ${want} in MetaMask. Nothing was requested.`);
  setBusy(label);try{await fn();await refresh();}catch(err){setMsg(`${label}: ${String((err as {shortMessage?:string}).shortMessage??(err as Error).message).slice(0,400)}`);}finally{setBusy('');}
 }
 /** Decodes the server-prepared settle calldata and checks it is settle() for exactly rec.planHash on this account. */
 const settleArgs=():readonly unknown[]|null=>{if(!rec.prepared||!rec.planHash||!exAbi||!cfgS)return null;try{const d=decodeFunctionData({abi:exAbi,data:rec.prepared});if(d.functionName!=='settle')return null;const p=(d.args as unknown[])[0] as SettlementPlan;
  if(hashPlan(p,11155111,cfgS.executor)!==rec.planHash.toLowerCase()||p.account.toLowerCase()!==cfgS.account.toLowerCase()||p.intentId!==rec.intentId)return null;return d.args as readonly unknown[];}catch{return null;}};
 /** Decodes the server-prepared cancel calldata: must be cancelIntent(rec.intentId). */
 const cancelArgs=():readonly unknown[]|null=>{if(!rec.cancelPrepared||!rec.intentId||!exAbi)return null;try{const d=decodeFunctionData({abi:exAbi,data:rec.cancelPrepared});return d.functionName==='cancelIntent'&&(d.args as Hex[])[0]===rec.intentId?d.args as readonly unknown[]:null;}catch{return null;}};
 const requests=(): Partial<Record<MetaRequest['id'],MetaRequest>>=>{if(!cfgS||!exAbi)return {};const r:Partial<Record<MetaRequest['id'],MetaRequest>>={};
  if(rec.hard)r.registerIntent=callRequest('registerIntent','Register the intent (immutable bounds)',cfgS.executor,exAbi,'registerIntent',[rec.hard],[`recipient ${rec.hard.recipient} (${rec.supplierName??ENS_NAMES[1].name})`,`tokenIn WETH, absolute max ${formatEther(rec.hard.absoluteMaxInput)} WETH`,`output floor ${formatUnits(rec.hard.outputs[0].minAmount,6)} USDC`,`fees ${rec.hard.fees.join(', ')} · pools ${rec.hard.pools.join(', ')}`,`deadline ${new Date(Number(rec.hard.deadline)*1000).toLocaleString()}`]);
  r.approve=callRequest('approve','Approve the executor for exactly the plan input',cfgS.tokenIn,weth as Abi,'approve',[cfgS.executor,requestedAmount],[`WETH.approve(${cfgS.executor}, ${requestedAmount} wei = ${formatEther(requestedAmount)} WETH)`]);
  const st6=settleArgs();if(st6){const p=st6[0] as SettlementPlan;r.settle=callRequest('settle','Settle the approved plan',cfgS.executor,exAbi,'settle',st6,[`plan ${rec.planHash!.slice(0,18)}… (prepared by the server, decoded and re-hashed here)`,`${formatEther(p.amountIn)} WETH → ≥ ${formatUnits(p.minAmountOut,6)} USDC to ${p.recipient}`,`fee ${p.fee}, deadline ${new Date(Number(p.deadline)*1000).toLocaleTimeString()}`,`${(st6[3] as unknown[]).length} plan-bound consent(s) attached`]);}
  const cd=cancelDefs({registry:cfgS.registry,executor:cfgS.executor},exAbi);r.cancelGuard=guardRequest(pc(),cfg!,cd,'cancelGuard');r.cancelRole=roleRequest(pc(),cfg!,cd,'cancelRole');
  const ca=cancelArgs();if(ca)r.cancel=callRequest('cancel','Cancel the intent',cfgS.executor,exAbi,'cancelIntent',ca,[`ConsentExecutor.cancelIntent(${rec.intentId})`,'Only the governed account can cancel; the intent can then never settle']);
  return r;};
 const checkCancel=async(id:string)=>{if(id!=='cancelGuard'&&id!=='cancelRole'&&id!=='cancel')return;
  const sel=cancelDefs({registry:cfgS!.registry,executor:cfgS!.executor},exAbi!)[0].selector;
  const state=await readCancelState(pc(),cfgS!.account,cfgS!.owner,cfgS!.executor,sel);setCancelPerm(state);assertCancelStep(state,id);
 };
 const sign=(id:'registerIntent'|'approve'|'settle'|'cancelGuard'|'cancelRole'|'cancel')=>run(`Sign ${id}`,'owner',async()=>{const r=requests()[id];if(!r)throw new Error('Not ready.');await checkCancel(id);
  if(id==='settle'){const f=await api<{ready:boolean;result:string;checkedBlock:bigint}>(`/plans/${rec.planHash}/preflight`,{method:'POST',body:{}});setPf(f);if(!f.ready)throw new Error(`Server preflight returned ${f.result}; not signing.`);}
  if(id==='registerIntent'){const n=await pc().readContract({address:cfgS!.executor,abi:exAbi!,functionName:'accountIntentNonce',args:[cfgS!.account]}) as bigint;save({intentId:intentIdFor(11155111,cfgS!.executor,cfgS!.account,n)});}
  if(id==='registerIntent'||id==='approve'||id==='settle'){const verified=await fetch('/api/setup/swap-config?account='+encodeURIComponent(cfgS!.account),{cache:'no-store'});const check=await verified.json();if(!verified.ok||check.error||check.owner?.toLowerCase()!==cfgS!.owner.toLowerCase()||check.broadcaster?.toLowerCase()!==cfgS!.broadcaster.toLowerCase())throw Error('Treasury configuration changed. Reload before signing.');}const m=await signRequest(pc(),wallet(),cfg!,r);setSigned(p=>({...p,[id]:m}));setMsg(`Owner signed “${r.label}”. Switch to Caelivren Broadcaster to submit.`);});
 const submit=(id:'registerIntent'|'approve'|'settle'|'cancelGuard'|'cancelRole'|'cancel',key:'intentTx'|'approveTx'|'settleTx'|'cancelGuardTx'|'cancelRoleTx'|'cancelTx')=>run(`Submit ${id}`,'broadcaster',async()=>{const r=requests()[id];const m=signed[id];if(!r||!m)throw new Error('Owner signature missing.');await checkCancel(id);
  const h=await submitSigned(pc(),wallet(),cfg!,r,m);setSigned(p=>{const n={...p};delete n[id];return n;});
  if(id==='settle'&&rec.operationId){save({settleTx:h});await api(`/operations/${rec.operationId}/submitted`,{method:'POST',body:{txHash:h}}).catch(()=>{});}
  if(id==='cancel'&&rec.cancelOpId){save({cancelTx:h});await api(`/operations/${rec.cancelOpId}/submitted`,{method:'POST',body:{txHash:h}}).catch(()=>{});}
  try{await confirmGoverned(pc(),cfg!,h,[regAbi!,exAbi!]);}catch(err){throw new Error(`${h}: verification did not complete: ${String((err as Error).message).slice(0,160)}. Stop and verify the canonical receipt, inner events and current state before deciding whether any new request is needed. Do not replay this request.`);}
  save({[key]:h});
  if(id==='cancel'&&rec.cancelOpId){const o=await api<{status:string}>(`/operations/${rec.cancelOpId}`);setCancelOp(o.status);setMsg(`Cancellation operation ${o.status}.`);return;}
  if(id==='settle'&&rec.operationId){const o=await api<{status:string;txHash:Hex|null;detail:Record<string,unknown>}>(`/operations/${rec.operationId}`);setOp(o);setMsg(`Settlement operation ${o.status}.`);return;}
  setMsg(`${r.label}: confirmed.`);});

 if(!cfgS)return <section className="panel setup-panel"><div className="section-kicker">05 / GOVERNED UNISWAP SETTLEMENT</div><p>Loading…</p></section>;
 if(cfgS.error)return <section className="panel setup-panel"><div className="section-kicker">05 / GOVERNED UNISWAP SETTLEMENT</div><p className="notice">{cfgS.error}</p></section>;
 const funded=(st.accountWeth??0n)>=requestedAmount;const approved=st.allowance===requestedAmount;const settled=st.status===2;const cancelled=st.status===3;const busyAny=!!busy||proposalInvalid;
 const step=(n:string,title:string,ok:boolean,body:React.ReactNode)=><div className="setup-step" role="group" aria-label={title}><div className="check-row"><strong>{ok?'✓':n} {title}</strong></div>{body}</div>;
 return <section className="panel setup-panel"><div className="section-kicker">05 / GOVERNED UNISWAP SETTLEMENT</div><h2>Pay the ENS-resolved supplier, within signed bounds.</h2>
  <p>Connected: <strong>{role}</strong> · account WETH {st.accountWeth===undefined?'—':formatEther(st.accountWeth)} · executor allowance {st.allowance===undefined?'—':formatEther(st.allowance)} · supplier USDC {st.supplierUsdc===undefined?'—':formatUnits(st.supplierUsdc,6)}{rec.intentId&&<> · intent status {st.status===undefined?'— (connect a wallet on Sepolia to read)':['NONE','ACTIVE','SETTLED','CANCELLED'][st.status]}</>}</p>
  <div className="notice">Before each submission, verify Ethereum Sepolia, the selected role and a fresh simulation. Compare the wallet&apos;s target, calldata and gas with the prepared request: wallet routing can alter them. Review current fees. A mined outer receipt still needs inner-execution verification.</div>
  {!rec.intentId&&!rec.hard&&!rec.fundDepositTx&&!rec.fundTransferTx&&<section className="proposal-panel"><h3>Review a payment proposal</h3><p className="muted">Paste the advisory JSON from the public agent, or a supported instruction. It contains no signature or authority; all actual registration and route discovery happen again locally.</p><label>Supplier ENS name<input value={supplierName} disabled={busyAny} onChange={e=>{setSupplierName(e.target.value);setProposalReview(null);}}/></label><label>Payment instruction or advisory handoff<textarea value={proposalText} maxLength={1024} onChange={e=>{setProposalText(e.target.value);setProposalReview(null);}} placeholder="Pay 0.00015 WETH to caelivren-supplier.eth with fewest authorities"/></label><div className="setup-actions"><button className="button" disabled={busyAny} onClick={()=>{try{const advice=proposalText.trim().startsWith('{')?parseHandoff(proposalText):undefined;const draft=advice?parseLanguageIntent(`Pay ${advice.amount} WETH to ${advice.supplier} with ${advice.goal==='highest-output'?'highest output':'fewest authorities'}`):parseLanguageIntent(proposalText,supplierName.trim());setProposalReview({draft,advice});setMsg('Review the proposed amount and objective before applying.');}catch(e){setProposalReview(null);setMsg((e as Error).message);}}}>Review proposal</button><button className="button" disabled={!proposalReview||busyAny} onClick={()=>{if(!proposalReview)return;try{parseBounds(boundsInput,parseEther(proposalReview.draft.amount));}catch(e){setMsg((e as Error).message);return;}save({proposal:proposalReview.draft,advice:proposalReview.advice});setProposalReview(null);setSigned({});setMsg('Reviewed proposal applied. No wallet action taken; fresh ENS bounds and discovery still required.');}}>Apply reviewed proposal</button></div>{proposalReview&&<p role="status">{proposalReview.draft.amount} WETH → USDC to {proposalReview.draft.supplier}; {proposalReview.draft.goal}{proposalReview.advice&&<> · advisory fee {proposalReview.advice.fee/10000}% at block {proposalReview.advice.block} (will be recalculated)</>}</p>}{proposalInvalid&&<p role="alert">Stored proposal is invalid. Clear only the unregistered proposal using the button below.</p>}{proposalInvalid&&<button className="button" disabled={!!busy} onClick={()=>{save({proposal:undefined,advice:undefined});setMsg('Invalid unregistered proposal cleared.');}}>Clear unregistered proposal</button>}{rec.proposal&&<p>Applied: {rec.proposal.amount} WETH · {rec.proposal.goal}</p>}</section>}
  {!rec.intentId&&!rec.hard&&<div className="setup-actions"><button className="button compact" disabled={busyAny} onClick={()=>run('Resume intent','read',async()=>{
   const client=publicSepolia();
   const blockNumber=await client.getBlockNumber();
   const contract={address:cfgS.executor,abi:cfgS.artifacts.executor.abi,blockNumber};
   const count=await client.readContract({...contract,functionName:'accountIntentNonce',args:[cfgS.account]}) as bigint;
   if(count===0n)throw new Error('This governed account has no registered intents.');
   const intentId=intentIdFor(11155111,cfgS.executor,cfgS.account,count-1n);
   const status=await client.readContract({...contract,functionName:'status',args:[intentId]});
   if(Number(status)!==1)throw new Error('The latest registered intent is no longer active.');
   save({intentId});
   setMsg(`Resumed intent ${intentId}.`);
  })}>Resume latest active intent</button></div>}
  {step('1','Fund the governed account for the exact reviewed input (owner)',funded,<div className="setup-actions">
   <button className="button compact" disabled={busyAny||role!=='owner'||funded} onClick={()=>run('Wrap ETH','owner',async()=>{const h=await wallet().writeContract({chain:sepolia,account:connected as Address,address:cfgS.tokenIn,abi:weth,functionName:'deposit',value:requestedAmount});save({fundDepositTx:h});await pc().waitForTransactionReceipt({hash:h});})}>Wrap {formatEther(requestedAmount)} ETH → WETH</button>{tx(rec.fundDepositTx)}
   <button className="button compact" disabled={busyAny||role!=='owner'||funded} onClick={()=>run('Transfer WETH','owner',async()=>{const h=await wallet().writeContract({chain:sepolia,account:connected as Address,address:cfgS.tokenIn,abi:weth,functionName:'transfer',args:[cfgS.account,requestedAmount]});save({fundTransferTx:h});await pc().waitForTransactionReceipt({hash:h});})}>Send WETH to the account</button>{tx(rec.fundTransferTx)}</div>)}
  {step('2','Register the intent: immutable bounds',!!rec.intentTx&&(st.status??0)>=1,<>
   {!rec.hard&&!rec.intentId&&<section className="proposal-panel"><h3>Customize immutable payment bounds</h3><p className="muted">These settings are proposals until you explicitly prepare and register the intent. Existing signed bounds cannot change.</p><label>Maximum input (WETH)<input value={boundsInput.cap} onChange={e=>setBoundsInput({...boundsInput,cap:e.target.value})}/></label><label>Minimum output (test USDC)<input value={boundsInput.floor} onChange={e=>setBoundsInput({...boundsInput,floor:e.target.value})}/></label><label>Deadline duration (minutes)<input value={boundsInput.durationMinutes} onChange={e=>setBoundsInput({...boundsInput,durationMinutes:e.target.value})}/></label><div className="setup-actions">{[500,3000].map(fee=><label key={fee}><input type="checkbox" checked={boundsInput.fees.includes(fee)} onChange={e=>setBoundsInput({...boundsInput,fees:e.target.checked?[...boundsInput.fees,fee]:boundsInput.fees.filter(f=>f!==fee)})}/>{fee/10000}% V3 pool</label>)}</div></section>}

   {!rec.hard&&<label>Supplier ENS name<input value={supplierName} disabled={busyAny} onChange={e=>setSupplierName(e.target.value)}/></label>}{!rec.hard&&<div className="setup-actions"><button className="button compact" disabled={busyAny} onClick={()=>run('Prepare intent','read',async()=>{const c=publicSepolia();const b=await c.getBlock();const s={name:supplierName.trim(),addr:cfgS.signers[1]};if(rec.proposal&&rec.proposal.supplier!==s.name)throw Error("Reviewed proposal names a different supplier.");const verified=await api<{supplierSignerMatch:boolean;address:Address}>('/suppliers?name='+encodeURIComponent(s.name)+'&account='+encodeURIComponent(cfgS.account));if(!verified.supplierSignerMatch||verified.address.toLowerCase()!==s.addr.toLowerCase())throw Error("Supplier must match the enrolled supplier authority.");const r=await resolveProvider(c as never,s.name,{addr:s.addr,endpointRequired:true},b.number!);
    if(r.status!=='OK')throw new Error(`${s.name} did not resolve cleanly (${r.status}); recipient not set.`);setSt(p=>({...p,ens:`${s.name} → ${r.addr} at block ${r.block}`}));
    const bounds=parseBounds(boundsInput,requestedAmount);const pf=await pools(c,cfgS.uniswapFactory,cfgS.tokenIn,cfgS.tokenOut,b.number!);const permitted=Object.fromEntries(Object.entries(pf).filter(([fee])=>bounds.fees.includes(Number(fee))));const hard=buildHard(cfgS.account,r.addr!,cfgS.tokenIn,cfgS.tokenOut,permitted,b.timestamp);save({supplierName:s.name,bounds:boundsInput,hard:{...hard,absoluteMaxInput:bounds.cap,outputs:[{token:cfgS.tokenOut,minAmount:bounds.floor}],fees:bounds.fees,deadline:b.timestamp+bounds.ttl}});})}>Resolve supplier and prepare bounds</button></div>}
   {st.ens&&<p className="muted">{st.ens}</p>}
   {rec.hard&&<ul className="setup-list">{requests().registerIntent?.summary.map(x=><li key={x}><code>{x}</code></li>)}</ul>}
   {rec.hard&&!rec.intentTx&&<div className="setup-actions"><button className="button compact" disabled={busyAny||role!=='owner'} onClick={()=>sign('registerIntent')}>{signed.registerIntent?'✓ Signed — re-sign':'Sign as owner'}</button><button className="button compact primary" disabled={busyAny||role!=='broadcaster'||!signed.registerIntent} onClick={()=>submit('registerIntent','intentTx')}>Submit as broadcaster</button></div>}{tx(rec.intentTx)}</>)}
  {step('3','Approve the executor for exactly the plan input',approved||settled,<>
   <ul className="setup-list">{requests().approve?.summary.map(x=><li key={x}><code>{x}</code></li>)}</ul>
   {!approved&&!settled&&<div className="setup-actions"><button className="button compact" disabled={busyAny||role!=='owner'||!rec.intentTx||!funded} onClick={()=>sign('approve')}>{signed.approve?'✓ Signed — re-sign':'Sign as owner'}</button><button className="button compact primary" disabled={busyAny||role!=='broadcaster'||!signed.approve} onClick={()=>submit('approve','approveTx')}>Submit as broadcaster</button></div>}{tx(rec.approveTx)}</>)}
  {step('4','Server discovery: ENS manifest, pinned quotes, solver',!!rec.planHash,<>
   {!settled&&<div className="setup-actions"><button className="button compact" disabled={busyAny||!rec.intentId||st.status!==1} onClick={()=>run('Discover','any',async()=>{
    const r=await api<Discovery>(`/intents/${rec.intentId}/discover`,{method:'POST',body:{supplierName:rec.supplierName??supplierName,amountIn:requestedAmount.toString()}});setDisc(r);
    if(!r.selectedPlanHash)throw new Error('No eligible plan (output floor or bounds not met). Nothing to sign.');
    const eligible=r.plans.filter(p=>p.paretoStatus==='NONDOMINATED'&&!p.hardRejections.length);const best=rec.proposal?.goal==='highest-output'?eligible.reduce((a,b)=>b.quotedAmountOut>a.quotedAmountOut?b:a):r.plans.find(p=>p.planHash===r.selectedPlanHash)!;
    if(rec.advice&&best.fee!==rec.advice.fee)setMsg('Fresh quoted route differs from the advisory fee. Review the newly selected exact plan; no consent was inherited.');
    save({planHash:best.planHash,snapshotId:r.snapshotId,settleKey:undefined,operationId:undefined,prepared:undefined});setPf(null);setOp(null);})}>{rec.planHash?'Rediscover (needs new consent)':'Discover plans'}</button></div>}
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
  {rec.intentId&&step('7','Or cancel the intent instead (FR-14)',cancelled,<>
   <p className="muted">Cancelling makes the intent permanently unsettleable, including with stored consents. It needs ConsentExecutor.cancelIntent enabled once on the governed account: one guard batch and one role batch, each owner-signed and broadcaster-submitted. Status: {cancelPerm===null?'unknown':cancelPerm.registered&&cancelPerm.executorOnly&&cancelPerm.owner&&cancelPerm.broadcaster?'enabled':'not enabled'}.</p>
   {cancelPerm&&!(cancelPerm.registered&&cancelPerm.executorOnly&&cancelPerm.owner&&cancelPerm.broadcaster)&&<>
    <ul className="setup-list">{[...(requests().cancelGuard?.summary??[]),...(requests().cancelRole?.summary??[])].map(x=><li key={x}><code>{x}</code></li>)}</ul>
    <div className="setup-actions"><button className="button compact" disabled={busyAny||role!=='owner'||cancelPerm.registered} onClick={()=>sign('cancelGuard')}>{signed.cancelGuard?'✓ Signed — re-sign':'7a Sign guard batch (owner)'}</button><button className="button compact primary" disabled={busyAny||role!=='broadcaster'||cancelPerm.registered||!signed.cancelGuard} onClick={()=>submit('cancelGuard','cancelGuardTx')}>Submit</button>{tx(rec.cancelGuardTx)}</div>
    <div className="setup-actions"><button className="button compact" disabled={busyAny||role!=='owner'||!cancelPerm.registered||!cancelPerm.executorOnly||(cancelPerm.owner&&cancelPerm.broadcaster)} onClick={()=>sign('cancelRole')}>{signed.cancelRole?'✓ Signed — re-sign':'7b Sign role batch (owner)'}</button><button className="button compact primary" disabled={busyAny||role!=='broadcaster'||!cancelPerm.registered||!cancelPerm.executorOnly||(cancelPerm.owner&&cancelPerm.broadcaster)||!signed.cancelRole} onClick={()=>submit('cancelRole','cancelRoleTx')}>Submit</button>{tx(rec.cancelRoleTx)}</div></>}
   {!settled&&!cancelled&&cancelPerm?.registered&&cancelPerm.executorOnly&&cancelPerm.owner&&cancelPerm.broadcaster&&<>
    <div className="setup-actions"><button className="button compact" disabled={busyAny||!!rec.cancelPrepared} onClick={()=>run('Prepare cancel','any',async()=>{const key=rec.cancelKey??crypto.randomUUID();save({cancelKey:key});
     const prep=await api<{operationId:string;calldata:Hex;target:Address;account:Address}>(`/intents/${rec.intentId}/cancel`,{method:'POST',body:{},idempotencyKey:key});
     if(prep.target.toLowerCase()!==cfgS.executor.toLowerCase()||prep.account.toLowerCase()!==cfgS.account.toLowerCase())throw new Error('Prepared cancel targets an unexpected contract or account. Stop.');
     save({cancelOpId:prep.operationId,cancelPrepared:prep.calldata});})}>7c Prepare cancelIntent</button></div>
    {rec.cancelPrepared&&!cancelArgs()&&<p className="notice">Prepared calldata is not cancelIntent for this intent. Do not sign.</p>}
    <ul className="setup-list">{requests().cancel?.summary.map(x=><li key={x}><code>{x}</code></li>)}</ul>
    <div className="setup-actions"><button className="button compact" disabled={busyAny||role!=='owner'||!requests().cancel} onClick={()=>sign('cancel')}>{signed.cancel?'✓ Signed — re-sign':'Sign cancel as owner'}</button><button className="button compact primary" disabled={busyAny||role!=='broadcaster'||!signed.cancel} onClick={()=>submit('cancel','cancelTx')}>Submit as broadcaster</button></div></>}
   {tx(rec.cancelTx)}{cancelOp&&<p className="muted">Cancellation operation: <strong>{cancelOp}</strong></p>}</>)}
  {(settled&&rec.settleTx||cancelled)&&<div className="setup-actions"><span className="muted">This intent is settled or cancelled and cannot settle again. A new run needs a new intent, new funding/approval, a fresh quote and a new Treasury consent (all new Sepolia writes).</span><button className="button compact" disabled={busyAny} onClick={()=>{const h=JSON.parse(localStorage.getItem(KEY+'.history')||'[]');h.push(localStorage.getItem(KEY));localStorage.setItem(KEY+'.history',JSON.stringify(h));localStorage.removeItem(KEY);setRec({});setSupplierName(ENS_NAMES[1].name);setSigned({});setDisc(null);setPv(null);setPf(null);setOp(null);setProposalReview(null);setProposalText('');setBoundsInput(DEFAULT_BOUNDS);setMsg('Previous run archived in this browser. The settled intent stays on Sepolia.');}}>Start a new intent</button></div>}
  {busy&&<p className="notice" role="status">{busy}… review the request in your wallet.</p>}{msg&&<p className="notice" role="status">{msg}</p>}
 </section>;
}
