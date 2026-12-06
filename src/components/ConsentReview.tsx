'use client';
/**
 * Exact-plan consent review (FR-07). An authority opens /consent/<planHash> in its own browser and wallet, reviews the
 * whole plan and its own requested exception, and signs only that ConsentDelta. Before any signature request the
 * page checks locally that:
 *  - the plan hashes to the link's planHash;
 *  - the server's typed data is bound to this plan and matches the listed exception;
 *  - its window is valid.
 * The domain is built locally (CF-1 `ConsentFrontier` v1) rather than taken from the server. The server then
 * re-verifies the signature against the enrolled on-chain authority. Nothing is stored in this browser.
 */
import {useCallback,useEffect,useState} from 'react';
import {createPublicClient,createWalletClient,custom,decodeFunctionData,formatUnits,parseAbi,recoverTypedDataAddress,type Address,type Hex} from 'viem';
import {sepolia} from 'viem/chains';
import {domain} from '@/src/protocol/hashes';
import {signingTypes} from '@/src/protocol/signing-types';
import type {ConsentDelta,RequiredAtom} from '@/src/protocol/types';
import {PUBLIC_SETUP} from '@/src/setup/public-config';
import {ENS_NAMES} from '@/src/ens/config';
import {isProtectedWallet,SEPOLIA_CHAIN_HEX,type Provider} from '@/src/wallet/testnet';
import {api,ApiFailure,KIND_LABEL} from '@/src/client/api';
import {checkRequest,planIntegrity,type PlanView} from '@/src/client/consent-check';
export type {PlanView};

const CHAIN=11155111;
const BURN_ABI=parseAbi(['function burnNonce(bytes32 id,uint256 nonce)']);
const lc=(a:string)=>a.toLowerCase();
const TOKENS:Record<string,{sym:string;dec:number}>={[lc(PUBLIC_SETUP.tokenIn)]:{sym:'WETH',dec:18},[lc(PUBLIC_SETUP.tokenOut)]:{sym:'USDC',dec:6}};
export const amt=(token:string,v:bigint)=>{const t=TOKENS[lc(token)];return t?`${formatUnits(v,t.dec)} ${t.sym}`:`${v} (raw units of ${token})`;};
export const who=(a:string)=>{const n=ENS_NAMES.find(x=>lc(x.addr)===lc(a));const r=lc(a)===lc(PUBLIC_SETUP.account)?'governed account':lc(a)===lc(PUBLIC_SETUP.signers[0])?'Treasury signer':lc(a)===lc(PUBLIC_SETUP.signers[1])?'Supplier signer':lc(a)===lc(PUBLIC_SETUP.signers[2])?'Security signer':'';return `${a}${n?` (${n.name})`:''}${r?` · ${r}`:''}`;};
const time=(s:bigint)=>new Date(Number(s)*1000).toLocaleString();
export default function ConsentReview({planHash}:{planHash:string}){
 const eth=()=>(window as unknown as {ethereum?:Provider}).ethereum;
 const [v,setV]=useState<PlanView|null>(null);const [err,setErr]=useState('');const [connected,setConnected]=useState('');
 const [req,setReq]=useState<{index:number;message:ConsentDelta}|null>(null);const [busy,setBusy]=useState('');const [msg,setMsg]=useState('');
 const load=useCallback(()=>api<PlanView>(`/plans/${planHash}`).then(p=>{setV(p);setErr('');}).catch((e:Error)=>setErr(e.message)),[planHash]);
 useEffect(()=>{load();const refresh=()=>{load();};window.addEventListener('caelivren-session-changed',refresh);return()=>window.removeEventListener('caelivren-session-changed',refresh);},[load]);
 useEffect(()=>{const e=eth();if(!e?.on)return;const acc=(a:unknown)=>setConnected(lc((a as string[])[0]||''));e.on('accountsChanged',acc);e.request({method:'eth_accounts'}).then(acc).catch(()=>{});return()=>{e.removeListener?.('accountsChanged',acc);};},[]);
 if(err)return <main id="main-content" tabIndex={-1} className="page"><section className="panel setup-panel"><div className="section-kicker">CONSENT REVIEW</div><p className="notice" role="alert">{err}</p><button className="button" onClick={load}>Retry loading plan</button><a className="muted" href="/">Return to workspace</a></section></main>;
 if(!v)return <main id="main-content" tabIndex={-1} className="page"><section className="panel setup-panel"><div className="section-kicker">CONSENT REVIEW</div><p>Loading plan…</p></section></main>;
 const integrity=planIntegrity(v,planHash);
 const p=v.plan,h=v.intent.hard;const floor=h.outputs.find(o=>lc(o.token)===lc(p.tokenOut));
 const open=['AWAITING_CONSENT','READY','DIAGNOSED'].includes(v.status)&&v.intent.status==='ACTIVE';
 async function guard(atom:RequiredAtom):Promise<string|null>{
  const e=eth();if(!e)return 'MetaMask not found.';
  if(String(await e.request({method:'eth_chainId'}))!==SEPOLIA_CHAIN_HEX)return 'Select Ethereum Sepolia in MetaMask. Nothing was requested.';
  const [a]=await e.request({method:'eth_accounts'}) as string[];
  if(!a)return 'Connect a wallet first.';
  if(isProtectedWallet(a))return 'This is the protected real-funds wallet. Switch to the authority test account. Nothing was requested.';
  if(lc(a)!==lc(atom.authority))return `Select the authority ${atom.authority} in MetaMask. Nothing was requested.`;
  return null;
 }
 async function review(i:number){setMsg('');setReq(null);const atom=v!.requirements[i].atom;const g=await guard(atom);if(g)return setMsg(g);
  setBusy('Fetching the consent request');
  try{const r=await api<{typedData:{primaryType:string;types:Record<string,unknown>;message:ConsentDelta}}>(`/plans/${planHash}/consent-request?atom=${i}`);
   const bad=checkRequest(r.typedData,v!,atom);if(bad)throw new Error(`Refused before signing: ${bad}.`);
   setReq({index:i,message:r.typedData.message});}
  catch(e){setMsg((e as Error).message);}finally{setBusy('');}}
 async function sign(){if(!req)return;const atom=v!.requirements[req.index].atom;const g=await guard(atom);if(g)return setMsg(g);
  setBusy('Waiting for your wallet signature');setMsg('');
  try{const d=domain(CHAIN,v!.executor);const types={ConsentDelta:signingTypes.ConsentDelta};
   const w=createWalletClient({chain:sepolia,transport:custom(eth()!),account:atom.authority});
   const signature=await w.signTypedData({account:atom.authority,domain:d,types,primaryType:'ConsentDelta',message:req.message});
   const rec=await recoverTypedDataAddress({domain:d,types,primaryType:'ConsentDelta',message:req.message,signature});
   if(lc(rec)!==lc(atom.authority))throw new Error('Signature does not recover to the authority; not submitted.');
   const out=await api<{digest:Hex;stored:boolean;duplicate:boolean}>(`/plans/${planHash}/consents`,{method:'POST',body:{delta:req.message,signature}});
   setMsg(out.duplicate?'This consent was already stored.':`Consent verified by the server and stored (digest ${out.digest.slice(0,18)}…). It is valid only for this plan until ${time(req.message.validUntil)}.`);setReq(null);await load();}
  catch(e){setMsg(e instanceof ApiFailure?e.message:String((e as {shortMessage?:string}).shortMessage??(e as Error).message).slice(0,300));}finally{setBusy('');}}
 /** FR-14: the authority revokes its own stored consent on-chain (executor.burnNonce) from its own wallet. */
 async function burn(i:number){const r=v!.requirements[i];if(!r.consent)return;const g=await guard(r.atom);if(g)return setMsg(g);
  setMsg('');setBusy('Preparing the nonce burn');
  try{const prep=await api<{operationId:string;calldata:Hex;target:Address;from:Address}>(`/plans/${planHash}/consents/${r.consent}/burn`,{method:'POST',body:{},idempotencyKey:crypto.randomUUID()});
   if(lc(prep.target)!==lc(v!.executor)||lc(prep.from)!==lc(r.atom.authority))throw new Error('Prepared burn targets an unexpected contract or sender. Not sent.');
   const d=decodeFunctionData({abi:BURN_ABI,data:prep.calldata});if(d.functionName!=='burnNonce'||lc(String(d.args[0]))!==lc(r.atom.policyId))throw new Error('Prepared calldata is not burnNonce for this policy. Not sent.');
   setBusy('Confirm the burnNonce transaction in your wallet (untick Added protection)');
   const w=createWalletClient({chain:sepolia,transport:custom(eth()!),account:r.atom.authority});
   const h=await w.sendTransaction({chain:sepolia,account:r.atom.authority,to:prep.target,data:prep.calldata});
   await api(`/operations/${prep.operationId}/submitted`,{method:'POST',body:{txHash:h}});setBusy('Waiting for the transaction');
   await createPublicClient({chain:sepolia,transport:custom(eth()!)}).waitForTransactionReceipt({hash:h});
   const o=await api<{status:string}>(`/operations/${prep.operationId}`);setMsg(`Nonce burn ${o.status} (${h.slice(0,10)}…). ${o.status==='CONFIRMED'?'This consent can no longer be used.':'Check the transaction.'}`);await load();}
  catch(e){setMsg(e instanceof ApiFailure?e.message:String((e as {shortMessage?:string}).shortMessage??(e as Error).message).slice(0,300));}finally{setBusy('');}}
 const row=(k:string,val:React.ReactNode)=><tr key={k}><th>{k}</th><td>{val}</td></tr>;
 return <main id="main-content" tabIndex={-1} className="page"><section className="panel setup-panel">
  <div className="section-kicker">CONSENT REVIEW · SEPOLIA · {v.status}</div>
  <h2>Approve one exact plan, or nothing.</h2>
  <p className={integrity?'muted':'notice'}>{integrity?<>✓ Plan contents hash to <code>{planHash}</code> (checked in this browser).</>:<>✗ Plan contents do not hash to this link&apos;s plan hash. Do not sign.</>}</p>
  <table className="setup-table"><tbody>
   {row('Pays',`${amt(p.tokenIn,p.amountIn)} from ${who(p.account)}`)}
   {row('Recipient',who(p.recipient))}
   {row('Receives at least',`${amt(p.tokenOut,p.minAmountOut)} (quoted ${amt(p.tokenOut,v.quote.quotedAmountOut)} at block ${v.quote.blockNumber})`)}
   {row('Route',<>Uniswap v3 {p.fee/10000}% pool <code>{p.pool}</code> via router <code>{p.router}</code></>)}
   {row('Plan deadline',time(p.deadline))}
   {row('Intent bounds (immutable)',`max ${amt(h.tokenIn,h.absoluteMaxInput)} · floor ${floor?amt(floor.token,floor.minAmount):'—'} · fees ${h.fees.join(', ')} · intent ${v.intent.status}`)}
   {row('Candidate',`${v.title} · ${v.paretoStatus}${v.hardRejections.length?` · rejected: ${v.hardRejections.join(', ')}`:''}`)}
  </tbody></table>
  <h3>Exceptions this plan needs</h3>
  {v.requirements.length===0&&<p className="muted">None: this plan fits every current policy.</p>}
  <table className="setup-table"><thead><tr><th>Exception</th><th>Authority</th><th>Change</th><th>Consent</th><th></th></tr></thead><tbody>
   {v.requirements.map(r=><tr key={r.index}><td>{KIND_LABEL[r.atom.kind]??`kind ${r.atom.kind}`}</td><td><code>{who(r.atom.authority)}</code></td>
    <td>{r.atom.kind===1?`${amt(p.tokenIn,r.atom.oldValue)}  to  ${amt(p.tokenIn,r.atom.newValue)}`:`${r.atom.oldValue}  to  ${r.atom.newValue}`}</td>
    <td>{r.consent?`${r.consentStatus==='BURNED'?'✗ revoked (nonce burned)':r.consentStatus==='CONSUMED'?'✓ used in settlement':'✓ stored'} ${r.consent.slice(0,10)}…`:'missing'}
     {r.consent&&r.consentStatus==='STORED'&&lc(connected)===lc(r.atom.authority)&&<> <button className="button compact" disabled={!!busy} onClick={()=>burn(r.index)}>Revoke (burn nonce)</button></>}</td>
    <td>{!r.consent&&open&&integrity&&<button className="button compact" disabled={!!busy} onClick={()=>review(r.index)}>{lc(connected)===lc(r.atom.authority)?'Review request':'Review (connect authority)'}</button>}</td></tr>)}
  </tbody></table>
  {!connected&&<div className="setup-actions"><button className="button compact" onClick={()=>eth()?.request({method:'eth_requestAccounts'}).catch(()=>{})}>Connect wallet</button></div>}
  {connected&&<p className="muted">Connected: <code>{who(connected)}</code></p>}
  {req&&<div className="setup-step"><strong>Typed data you are about to sign (ConsentFrontier v1, chain {CHAIN}, verifying contract {v.executor})</strong>
   <ul className="setup-list">
    <li><code>planHash {req.message.planHash}</code></li>
    <li><code>{KIND_LABEL[req.message.kind]}: {req.message.kind===1?`${amt(p.tokenIn,req.message.oldValue)}  to  ${amt(p.tokenIn,req.message.newValue)}`:`${req.message.oldValue}  to  ${req.message.newValue}`}</code></li>
    <li><code>valid {time(req.message.validAfter)}  to  {time(req.message.validUntil)} · single-use nonce {req.message.nonce.toString()}</code></li>
   </ul>
   <p className="muted">This consent cannot be reused for any other plan, amount, recipient or route.</p>
   <div className="setup-actions"><button className="button compact primary" disabled={!!busy} onClick={sign}>Sign this consent in wallet</button><button className="button compact" disabled={!!busy} onClick={()=>setReq(null)}>Cancel</button></div></div>}
  {!open&&<p className="notice">This plan no longer accepts consent (plan {v.status}, intent {v.intent.status}).</p>}
  {busy&&<p className="notice">{busy}…</p>}{msg&&<p className="notice" role="status">{msg}</p>}
  <p className="muted"><a href={`/intents/${v.intent.intentId}`}>Intent lifecycle and audit  to </a></p>
 </section></main>;
}
