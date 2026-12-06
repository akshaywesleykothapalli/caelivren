'use client';
/** ENSv2 identity panel (P2). Mints free MockUSDC to the owner for registration and shows live Sepolia resolution versus expected records. Registration and record writes happen in the official ENS Sepolia app. */
import {useCallback,useEffect,useState} from 'react';
import {createPublicClient,createWalletClient,custom,formatUnits,parseAbi,type Address,type PublicClient} from 'viem';
import {sepolia} from 'viem/chains';
import {ENS_SEPOLIA,ENS_NAMES,ENDPOINT_KEY,MINT_USDC_UNITS} from '@/src/ens/config';
import {PUBLIC_SETUP} from '@/src/setup/public-config';
import {SEPOLIA_CHAIN_HEX,type Provider} from '@/src/wallet/testnet';
import {publicSepolia} from '@/src/client/public-sepolia';
import {resolveProvider,type Resolution} from '@/src/ens/resolve';
const erc=parseAbi(['function balanceOf(address) view returns(uint256)','function mint(address,uint256)']);
export default function EnsIdentity(){
 const eth=()=>(window as unknown as {ethereum?:Provider}).ethereum;
 const [bal,setBal]=useState<bigint|null>(null);const [rows,setRows]=useState<Resolution[]>([]);const [block,setBlock]=useState('');const [msg,setMsg]=useState('');const [busy,setBusy]=useState(false);const [mintTx,setMintTx]=useState('');const [reading,setReading]=useState(false);const [readError,setReadError]=useState('');
 const pc=useCallback(()=>createPublicClient({chain:sepolia,transport:custom(eth()!)}) as PublicClient,[]);
 const refresh=useCallback(async()=>{setReading(true);setReadError('');setRows([]);setBal(null);setBlock('');try{const c=publicSepolia();if(await c.getChainId()!==11155111)throw Error('RPC network mismatch');const b=await c.getBlock();const [balance,resolved]=await Promise.all([c.readContract({address:ENS_SEPOLIA.mockUsdc,abi:erc,functionName:'balanceOf',args:[PUBLIC_SETUP.owner],blockNumber:b.number}),Promise.all(ENS_NAMES.map(n=>resolveProvider(c,n.name,{addr:n.addr,endpointRequired:n.endpointRequired},b.number)))]);if((await c.getBlock({blockNumber:b.number})).hash!==b.hash)throw Error('Pinned block changed');setBal(balance);setRows(resolved);setBlock(b.number.toString());}catch(e){setReadError(e instanceof Error?e.message.split('\n')[0]:'ENS reads unavailable.');}finally{setReading(false);}},[]);
 useEffect(()=>{void refresh();},[refresh]);
 async function mint(){setMsg('');const e=eth();if(!e)return setMsg('MetaMask not found.');
  const [a]=await e.request({method:'eth_requestAccounts'}) as string[];if(String(await e.request({method:'eth_chainId'}))!==SEPOLIA_CHAIN_HEX)return setMsg('Select Ethereum Sepolia. Nothing was requested.');
  if((a||'').toLowerCase()!==PUBLIC_SETUP.owner.toLowerCase())return setMsg(`Select Caelivren Test (owner) ${PUBLIC_SETUP.owner}. Nothing was requested.`);
  setBusy(true);try{const c=pc();const w=createWalletClient({chain:sepolia,transport:custom(e),account:a as Address});
   const {request}=await c.simulateContract({account:a as Address,address:ENS_SEPOLIA.mockUsdc,abi:erc,functionName:'mint',args:[PUBLIC_SETUP.owner,MINT_USDC_UNITS]});
   const h=await w.writeContract(request);setMintTx(h);const r=await c.waitForTransactionReceipt({hash:h});setMsg(r.status==='success'?`Minted 20 MockUSDC in block ${r.blockNumber}.`:`Mint ${h} reverted.`);await refresh();}
  catch(err){setMsg(String((err as {shortMessage?:string}).shortMessage??(err as Error).message).slice(0,300));}finally{setBusy(false);}}
 return <section className="panel setup-panel"><div className="section-kicker">04 / ENSv2 PROVIDER IDENTITY</div><h2>Names resolve from Sepolia, not from config.</h2>
  <p>Owner MockUSDC: <strong>{bal===null?'—':formatUnits(bal,6)}</strong> (registrar test token {ENS_SEPOLIA.mockUsdc.slice(0,8)}…, no real value){block&&<> · block {block}</>}</p>
  <div className="setup-actions"><button className="button compact" disabled={busy} onClick={mint}>Mint 20 MockUSDC to owner</button>{mintTx&&<a href={`https://sepolia.etherscan.io/tx/${mintTx}`} target="_blank" rel="noreferrer">{mintTx.slice(0,10)}…{mintTx.slice(-6)} ↗</a>}<button className="button compact" disabled={busy||reading} onClick={()=>void refresh()}>{reading?'Reading Sepolia…':'Refresh ENS identity'}</button></div>
  {readError&&<p className="notice" role="alert">{readError} Refresh to retry.</p>}{ENS_NAMES.map(n=>{const r=rows.find(x=>x.name===n.name);const ok=r?.status==='OK';
   return <div className="check-row" key={n.name}><strong>{n.name} <span className="muted">· {n.role}</span></strong><span>{r?<>{ok?'✓':'✗'} {r.status}{n.endpointRequired&&r.endpoint?.startsWith('http:')?' (local development endpoint; public HTTPS required)':''} · addr {r.addr??'not set'}{n.endpointRequired&&<> · {ENDPOINT_KEY} {r.endpoint??'not set'}</>} · block {r.block??'—'}{r.detail&&<> · {r.detail}</>}</>:'not read'}</span><a href={`https://sepolia.app.ens.domains/${n.name}`} target="_blank" rel="noreferrer">Open in ENS app ↗</a></div>;})}
  {msg&&<p className="notice">{msg}</p>}</section>;
}
