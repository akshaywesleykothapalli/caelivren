'use client';
/** Explicit, off-chain wallet sign-in. Never requests token approvals or a chain transaction. */
import {useCallback,useEffect,useState} from 'react';
import {usePathname} from 'next/navigation';
import {createWalletClient,custom,type Address} from 'viem';
import {parseSiweMessage} from 'viem/siwe';
import {sepolia} from 'viem/chains';
import {isProtectedWallet,SEPOLIA_CHAIN_HEX,type Provider} from '@/src/wallet/testnet';
type Login={authenticated:boolean;address?:Address;csrfToken?:string;expiresAt?:string};
export default function WalletSession(){
 const pathname=usePathname();
 const [state,setState]=useState<Login>({authenticated:false}),[account,setAccount]=useState(''),[busy,setBusy]=useState(false),[message,setMessage]=useState('');
 const provider=()=>(window as unknown as {ethereum?:Provider}).ethereum;
 const load=useCallback(async()=>{const r=await fetch('/api/v1/auth/session',{cache:'no-store',credentials:'same-origin'});const b=await r.json();if(!r.ok)throw new Error(b.error?.message??'Session unavailable.');setState(b);return b as Login;},[]);
 useEffect(()=>{load().catch(e=>setMessage(e.message));const p=provider();if(!p)return;const accounts=(value:unknown)=>setAccount(String((value as string[])[0]??'').toLowerCase());p.request({method:'eth_accounts'}).then(accounts).catch(()=>{});p.on?.('accountsChanged',accounts);return()=>p.removeListener?.('accountsChanged',accounts);},[load]);
 async function signIn(){setBusy(true);setMessage('');try{
  const p=provider();if(!p)throw new Error('Open your separate test wallet to sign in.');
  if(await p.request({method:'eth_chainId'})!==SEPOLIA_CHAIN_HEX)throw new Error('Select Ethereum Sepolia in your test wallet.');
  const [a]=await p.request({method:'eth_requestAccounts'}) as Address[];
  if(!a||isProtectedWallet(a))throw new Error('Select a separate Sepolia test account. The protected wallet is blocked.');
  const r=await fetch('/api/v1/auth/challenge',{method:'POST',credentials:'same-origin',headers:{'Content-Type':'application/json'},body:JSON.stringify({address:a,chainId:11155111})});const challenge=await r.json();if(!r.ok)throw new Error(challenge.error?.message??'Sign-in challenge unavailable.');
  const m=parseSiweMessage(challenge.message),t=Date.now();
  if(m.domain!==window.location.host||m.uri!==window.location.origin||m.scheme!==window.location.protocol.slice(0,-1)||m.version!=='1'||m.chainId!==11155111||m.address?.toLowerCase()!==a.toLowerCase()||!m.nonce||!/^[0-9a-f]{32}$/.test(m.nonce)||!m.expirationTime||m.expirationTime.getTime()<=t||m.expirationTime.getTime()>t+301000||!m.issuedAt||Math.abs(m.issuedAt.getTime()-t)>60000||m.statement!=='Sign in to Caelivren. This session cannot sign or submit transactions.')throw new Error('The sign-in message does not match this site, wallet or network. Nothing was signed.');
  const signature=await createWalletClient({chain:sepolia,transport:custom(p),account:a}).signMessage({account:a,message:challenge.message});
  const check=await p.request({method:'eth_accounts'}) as string[];if(check[0]?.toLowerCase()!==a.toLowerCase()||await p.request({method:'eth_chainId'})!==SEPOLIA_CHAIN_HEX)throw new Error('Wallet or network changed. Sign in again.');
  const session=await fetch('/api/v1/auth/session',{method:'POST',credentials:'same-origin',headers:{'Content-Type':'application/json'},body:JSON.stringify({challengeId:challenge.challengeId,signature})});const result=await session.json();if(!session.ok)throw new Error(result.error?.message??'Sign-in failed.');setState(result);setAccount(a.toLowerCase());setMessage('Signed in. Transactions still need their own wallet review.');window.dispatchEvent(new Event('caelivren-session-changed'));
 }catch(e){setMessage(String((e as {shortMessage?:string}).shortMessage??(e as Error).message));}finally{setBusy(false);}}
 async function signOut(){setBusy(true);try{const s=await load();const r=await fetch('/api/v1/auth/session',{method:'DELETE',credentials:'same-origin',headers:{'X-CSRF-Token':s.csrfToken??''}});const b=await r.json();if(!r.ok)throw new Error(b.error?.message??'Sign-out failed.');setState({authenticated:false});setMessage('Signed out.');window.dispatchEvent(new Event('caelivren-session-changed'));}catch(e){setMessage((e as Error).message);}finally{setBusy(false);}}
 const matches=state.authenticated&&state.address?.toLowerCase()===account;
 return <aside className={`wallet-session ${pathname==='/'?'dashboard-session':''}`} aria-label="Wallet sign-in"><div><strong>{matches?'Signed in':'Wallet sign-in'}</strong><span>{state.authenticated?` · ${state.address?.slice(0,8)}…${state.address?.slice(-4)}`:' · Required for live API actions'}{state.authenticated&&!matches?' · Switch account or sign in again':''}</span><span className="muted"> · Off-chain sign-in; no payment authorization</span></div><div className="setup-actions"><button className="button compact" disabled={busy} onClick={signIn}>{busy?'Working…':matches?'Refresh sign-in':'Sign in with test wallet'}</button>{state.authenticated&&<button className="button compact" disabled={busy} onClick={signOut}>Sign out</button>}</div>{message&&<p role="status">{message}</p>}</aside>;
}
