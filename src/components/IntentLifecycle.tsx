'use client';
/**
 * Intent lifecycle and audit view (FR-15). Read-only. It shows:
 *  - the chain-projected intent;
 *  - every discovered plan with its consent link;
 *  - settlement operations, refreshed from receipts (CONFIRMED only when IntentSettled names the plan);
 *  - the server's sanitized audit trail.
 */
import {useCallback,useEffect,useState} from 'react';
import type {Hex} from 'viem';
import type {HardConstraints} from '@/src/protocol/types';
import {api} from '@/src/client/api';
import {amt,who} from './ConsentReview';

type Intent={intentId:Hex;status:string;hard:HardConstraints;hardHash:Hex;registrationTx:Hex;registeredBlock?:bigint};
type Plan={planHash:Hex;status:string;snapshotId:string;title:string|null;paretoStatus:string|null;createdAt:string};
type Op={operationId:string;route:string;planHash:Hex|null;status:string;txHash:Hex|null;createdAt:string;updatedAt:string;detail?:Record<string,unknown>};
const scan=(h:string,kind='tx')=><a href={`https://sepolia.etherscan.io/${kind}/${h}`} target="_blank" rel="noreferrer"><code>{h.slice(0,10)}…{h.slice(-6)}</code> ↗</a>;

export default function IntentLifecycle({intentId}:{intentId:string}){
 const [d,setD]=useState<{intent:Intent;plans:Plan[];operations:Op[]}|null>(null);const [audit,setAudit]=useState<{at:string;category:string;data:unknown}[]>([]);const [err,setErr]=useState('');
 const load=useCallback(async()=>{try{
  const r=await api<{intent:Intent;plans:Plan[];operations:Op[]}>(`/intents/${intentId}`);
  setD(r);
  setAudit((await api<{entries:{at:string;category:string;data:unknown}[]}>(`/intents/${intentId}/audit`)).entries);setErr('');
 }catch(e){setErr((e as Error).message);}},[intentId]);
 useEffect(()=>{load();const refresh=()=>{load();};window.addEventListener('caelivren-session-changed',refresh);return()=>window.removeEventListener('caelivren-session-changed',refresh);},[load]);
 if(err)return <main id="main-content" tabIndex={-1} className="page"><section className="panel setup-panel"><div className="section-kicker">INTENT LIFECYCLE</div><p className="notice" role="alert">{err}</p><button className="button" onClick={load}>Retry loading intent</button><a className="muted" href="/">Return to workspace</a></section></main>;
 if(!d)return <main id="main-content" tabIndex={-1} className="page"><section className="panel setup-panel"><div className="section-kicker">INTENT LIFECYCLE</div><p>Loading…</p></section></main>;
 const i=d.intent,h=i.hard;
 return <main id="main-content" tabIndex={-1} className="page"><section className="panel setup-panel">
  <div className="section-kicker">INTENT LIFECYCLE · SEPOLIA · {i.status}</div>
  <h2>Intent <code>{i.intentId.slice(0,10)}…{i.intentId.slice(-6)}</code></h2>
  <table className="setup-table"><tbody>
   <tr><th>Status (executor.status)</th><td>{i.status}</td></tr>
   <tr><th>Account</th><td><code>{who(h.account)}</code></td></tr>
   <tr><th>Recipient</th><td><code>{who(h.recipient)}</code></td></tr>
   <tr><th>Bounds</th><td>max {amt(h.tokenIn,h.absoluteMaxInput)} · {h.outputs.map(o=>`floor ${amt(o.token,o.minAmount)}`).join(', ')} · fees {h.fees.join(', ')} · deadline {new Date(Number(h.deadline)*1000).toLocaleString()}</td></tr>
   <tr><th>Registered</th><td>{scan(i.registrationTx)} · bounds hash <code>{i.hardHash.slice(0,18)}…</code> (checked against the event)</td></tr>
  </tbody></table>
  <h3>Plans ({d.plans.length})</h3>
  {d.plans.length===0?<p className="muted">No plans discovered through this server yet.</p>:<table className="setup-table"><thead><tr><th>Plan</th><th>Candidate</th><th>Status</th><th>Discovered</th></tr></thead><tbody>
   {d.plans.map(p=><tr key={p.planHash}><td><a href={`/consent/${p.planHash}`}><code>{p.planHash.slice(0,12)}…</code></a></td><td>{p.title??'—'} · {p.paretoStatus??''}</td><td>{p.status}</td><td>{new Date(p.createdAt).toLocaleString()}</td></tr>)}</tbody></table>}
  <h3>Operations ({d.operations.length})</h3>
  {d.operations.length===0?<p className="muted">None.</p>:<table className="setup-table"><thead><tr><th>Operation</th><th>Plan</th><th>Status</th><th>Transaction</th></tr></thead><tbody>
   {d.operations.map(o=><tr key={o.operationId}><td><code>{o.operationId.slice(0,8)}</code> · {o.route}</td><td>{o.planHash?<code>{o.planHash.slice(0,12)}…</code>:'—'}</td><td>{o.status}{o.detail?.confirmations!==undefined?` · ${String(o.detail.confirmations)} block(s)`:''}{o.detail?.amountOut!==undefined?` · out ${String(o.detail.amountOut)}`:''}</td><td>{o.txHash?scan(o.txHash):'—'}</td></tr>)}</tbody></table>}
  <p className="muted">INCLUDED means mined and awaiting the configured confirmation policy. CONFIRMED requires the matching executor event and that policy. ORPHANED requires fresh review; the server never resubmits.</p>
  <h3>Audit trail ({audit.length})</h3>
  {audit.length===0?<p className="muted">No server-side events recorded for this intent.</p>:<ol className="setup-list">{audit.map((a,k)=><li key={k}><code>{new Date(a.at).toLocaleString()} · {a.category}</code> <details><summary>data</summary><pre style={{whiteSpace:'pre-wrap',fontSize:'.75rem'}}>{JSON.stringify(a.data,(_k,x)=>typeof x==='bigint'?x.toString():x,1)}</pre></details></li>)}</ol>}
  <div className="setup-actions"><button className="button compact" onClick={load}>Refresh</button><a className="button compact" href={`/api/v1/intents/${intentId}/candidates`} target="_blank" rel="noreferrer">Export candidate manifest (JSON)</a><a className="muted" href="/">← Caelivren</a></div>
 </section></main>;
}
