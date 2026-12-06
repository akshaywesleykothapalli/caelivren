import {createPublicClient,decodeEventLog,fallback,formatEther,formatUnits,http,keccak256,parseAbi,parseEther,toHex,type Address,type Hex,type PublicClient} from 'viem';
import {sepolia} from 'viem/chains';
import {ENS_NAMES} from '../ens/config';
import {resolveProvider} from '../ens/resolve';
import {PUBLIC_SETUP as S} from '../setup/public-config';
import {buildHard,candidates,intentIdFor,pools,readPolicies,select,SWAP} from '../swap/live';
import {uniswap} from '../swap/deployments';
import type {EvaluatedCandidate} from '../protocol/types';

declare const __DEMO_CONFIG__:{executor:Address;registry:Address;settledIntent:Hex;settledTx:Hex;cancelledIntent:Hex;cancelledTx:Hex;rejectedTx:Hex};
const deployment=__DEMO_CONFIG__;
const registryAbi=parseAbi(['function root(address account) view returns (bytes32)','function getPolicy(bytes32 id) view returns ((address signer,uint64 version,bool paused,uint256 maxInput,(address token,bool accepted,uint256 invoiceMinimum)[] terms,uint24[] allowedFees))']);
const executorAbi=parseAbi(['function status(bytes32 id) view returns (uint8)','function accountIntentNonce(address account) view returns (uint256)','event IntentSettled(bytes32 indexed intentId,bytes32 indexed planHash,address account,address recipient,address tokenIn,address tokenOut,uint256 amountIn,uint256 amountOut,bytes32 policyRoot)','event IntentCancelled(bytes32 indexed intentId)']);
const pc=createPublicClient({chain:sepolia,ccipRead:false,transport:fallback([http('https://ethereum-sepolia-rpc.publicnode.com',{timeout:12000,retryCount:0}),http('https://sepolia.gateway.tenderly.co',{timeout:12000,retryCount:0})],{retryCount:0})}) as PublicClient;
const el=(id:string)=>document.getElementById(id)!;
const text=(id:string,value:string)=>{el(id).textContent=value;};
const button=el('refresh') as HTMLButtonElement;
function node<K extends keyof HTMLElementTagNameMap>(tag:K,content:string,css?:string){const n=document.createElement(tag);n.textContent=content;if(css)n.className=css;return n;}
function link(label:string,url:string){const a=node('a',label);a.href=url;a.target='_blank';a.rel='noopener noreferrer';return a;}

async function readManifest(endpoint:string,supplier:Address){
 const u=new URL(endpoint);
 // Only fetch HTTPS from this deployment's own origin, where the published manifest resides.
 if(u.protocol!=='https:'||u.username||u.password||u.origin!=='https://caelivren-supplier.pages.dev')throw Error('ENS endpoint is outside the verified public demonstration origin.');
 const response=await fetch(u.href,{credentials:'omit',redirect:'error',signal:AbortSignal.timeout(5000),cache:'no-store'});
 if(!response.ok||!response.headers.get('content-type')?.includes('application/json'))throw Error('Supplier manifest unavailable.');
 if(Number(response.headers.get('content-length'))>65536||!response.body)throw Error('Supplier manifest exceeds the size limit.');
 const reader=response.body.getReader();const chunks:Uint8Array[]=[];let size=0;
 try{for(;;){const part=await reader.read();if(part.done)break;size+=part.value.byteLength;if(size>65536){await reader.cancel();throw Error('Supplier manifest exceeds the size limit.');}chunks.push(part.value);}}
 finally{reader.releaseLock();}
 const body=new Uint8Array(size);let offset=0;for(const chunk of chunks){body.set(chunk,offset);offset+=chunk.byteLength;}
 const m=JSON.parse(new TextDecoder().decode(body)) as {schema?:string;name?:string;supplier?:string;chainId?:number;acceptedOutputTokens?:string[];acceptedFeeTiers?:number[]};
 if(m.schema!=='caelivren.supplier-manifest.v1'||m.name!==ENS_NAMES[1].name||m.supplier?.toLowerCase()!==supplier.toLowerCase()||m.chainId!==11155111||!Array.isArray(m.acceptedOutputTokens)||m.acceptedOutputTokens.length<1||m.acceptedOutputTokens.length>8||!m.acceptedOutputTokens.every(t=>typeof t==='string'&&/^0x[0-9a-f]{40}$/i.test(t))||!m.acceptedOutputTokens.some(t=>t.toLowerCase()===S.tokenOut.toLowerCase())||!Array.isArray(m.acceptedFeeTiers)||m.acceptedFeeTiers.length<1||m.acceptedFeeTiers.length>4||!m.acceptedFeeTiers.every(f=>[100,500,3000,10000].includes(f)))throw Error('Supplier manifest identity or terms mismatch.');
 return {fees:SWAP.fees.filter(f=>m.acceptedFeeTiers!.includes(f)),digest:keccak256(toHex(body))};
}
function renderPlan(c:EvaluatedCandidate,selected:boolean){
 const card=node('article','',selected?'card selected':'card');
 card.append(node('h3',`${c.plan.fee/10000}% Uniswap pool`),node('span',selected?'Selected · '+c.paretoStatus:c.paretoStatus,'tag'),node('p',formatUnits(c.quote.quotedAmountOut,6)+' USDC','quote'),node('p',`Minimum ${formatUnits(c.plan.minAmountOut,6)} USDC · ${c.required.length} exact exception(s)`,'summary'));
 const atoms=node('div','','atoms');if(c.hardRejections.length)atoms.append(node('p','Ineligible: '+c.hardRejections.join(', ')));
 else if(!c.required.length)atoms.append(node('p','No policy exceptions required.'));
 else for(const a of c.required)atoms.append(node('p',a.kind===1?`Treasury: ${formatEther(a.oldValue)} → ${formatEther(a.newValue)} WETH`:a.kind===2?'Supplier: accept the output asset':`Security: permit fee tier ${a.newValue}`));
 card.append(atoms);return card;
}
async function proofCard(kind:'settlement'|'cancellation',id:Hex,hash:Hex,finalized:bigint){
 const [receipt,status]=await Promise.all([pc.getTransactionReceipt({hash}),pc.readContract({address:deployment.executor,abi:executorAbi,functionName:'status',args:[id],blockNumber:finalized})]);
 if(receipt.status!=='success'||receipt.blockNumber>finalized||(await pc.getBlock({blockNumber:receipt.blockNumber})).hash!==receipt.blockHash)throw Error('Historical receipt not finalized.');
 const event=receipt.logs.filter(l=>l.address.toLowerCase()===deployment.executor.toLowerCase()).flatMap(l=>{try{return [decodeEventLog({abi:executorAbi,data:l.data,topics:l.topics})]}catch{return []}}).find(e=>kind==='settlement'?e.eventName==='IntentSettled'&&e.args.intentId===id:e.eventName==='IntentCancelled'&&e.args.intentId===id);
 if(!event||Number(status)!==(kind==='settlement'?2:3))throw Error('Historical receipt and status mismatch.');
 const card=node('div','','proof-card');card.append(node('h3',kind==='settlement'?'Settled':'Cancelled'),node('p',event.eventName==='IntentSettled'?`${formatUnits(event.args.amountOut,6)} test USDC delivered`:'Existing intent cannot settle.'),node('p',`Block ${receipt.blockNumber}`,'muted'),link('Verified receipt ↗',`https://sepolia.etherscan.io/tx/${hash}`));return card;
}
async function rejectedProof(finalized:bigint){
 const receipt=await pc.getTransactionReceipt({hash:deployment.rejectedTx});
 if(receipt.status!=='reverted'||receipt.blockNumber>finalized||receipt.to?.toLowerCase()!==S.account.toLowerCase()||receipt.from.toLowerCase()!==S.owner.toLowerCase()||(await pc.getBlock({blockNumber:receipt.blockNumber})).hash!==receipt.blockHash)throw Error('Account-layer rejection receipt mismatch.');
 const card=node('div','','proof-card');card.append(node('h3','Rejected'),node('p','Owner submission without the broadcaster role reverted.'),node('p',`Block ${receipt.blockNumber}`,'muted'),link('Verified receipt ↗',`https://sepolia.etherscan.io/tx/${deployment.rejectedTx}`));return card;
}
async function refresh(){
 button.disabled=true;
 el('state').className='status';text('state','Reading live Sepolia identities and policies…');
 el('plans').replaceChildren();text('candidate-count','—');text('block','—');text('treasury','—');text('supplier','—');text('manifest','—');text('endpoint','—');(el('endpoint') as HTMLAnchorElement).removeAttribute('href');text('policy','Waiting for current policies.');
 try{
  if(await pc.getChainId()!==11155111)throw Error('RPC returned the wrong network.');
  const amountField=(el('amount') as HTMLInputElement).value;
  if(!/^\d+(?:\.\d{1,18})?$/.test(amountField))throw Error('Enter a valid WETH amount.');
  const amountIn=parseEther(amountField);if(amountIn<=0n||amountIn>SWAP.absoluteMaxInput)throw Error('Amount must stay within the immutable 0.0002 WETH maximum.');
  const block=await pc.getBlock();
  if(!block.hash||block.number===null)throw Error('No canonical pinned block.');
  const [treasury,supplier]=await Promise.all(ENS_NAMES.map(n=>resolveProvider(pc,n.name,{addr:n.addr,endpointRequired:n.endpointRequired},block.number)));
  if(treasury.status!=='OK'||supplier.status!=='OK'||!treasury.addr||!supplier.addr||!supplier.endpoint||supplier.blockHash!==block.hash||treasury.blockHash!==block.hash)throw Error('ENS identity verification failed.');
  text('block',`Block ${block.number}`);text('treasury',treasury.addr);text('supplier',supplier.addr);
  text('state','Fetching the ENS-named public manifest and fresh pool quotes…');
  const manifest=await readManifest(supplier.endpoint,supplier.addr);
  if(!manifest.fees.length)throw Error('The supplier accepts no supported pool fee.');
  const a=el('endpoint') as HTMLAnchorElement;a.href=supplier.endpoint;a.textContent=supplier.endpoint;a.target='_blank';
  text('manifest','Manifest verified · '+manifest.digest.slice(0,14)+'…');
  const [poolMap,live,nonce]=await Promise.all([pools(pc,uniswap.factory,S.tokenIn,S.tokenOut,block.number),readPolicies(pc,deployment.registry,registryAbi,treasury.addr,block.number),pc.readContract({address:deployment.executor,abi:executorAbi,functionName:'accountIntentNonce',args:[treasury.addr],blockNumber:block.number})]);
  const hard=buildHard(treasury.addr,supplier.addr,S.tokenIn,S.tokenOut,poolMap,block.timestamp);
  text('policy',`Treasury max ${formatEther(live.policies.treasury.maxInput)} WETH · allowed fee tiers ${live.policies.security.allowedFees.join(', ')} · current policy epochs ${live.policies.treasury.version}/${live.policies.supplier.version}/${live.policies.security.version}`);
  const {evaluated}=await candidates(pc,{chainId:11155111,executor:deployment.executor,router:uniswap.router,quoter:uniswap.quoter,intentId:intentIdFor(11155111,deployment.executor,treasury.addr,nonce),hard,policies:live.policies,root:live.root,poolByFee:poolMap,tokenOut:S.tokenOut,amountIn,fees:manifest.fees,block:{number:block.number,hash:block.hash,timestamp:block.timestamp}});
  if((await pc.getBlock({blockNumber:block.number})).hash!==block.hash)throw Error('Chain changed while discovering candidates. Refresh.');
  const selected=select(evaluated);
  el('plans').replaceChildren(...evaluated.map(c=>renderPlan(c,selected?.id===c.id)));
  text('candidate-count',evaluated.length+' LIVE CANDIDATES');
  text('state','Live discovery complete. Quotes and policy exceptions are preview-only.');
 }catch(error){el('state').className='status error';text('state',error instanceof Error?error.message.split('\n')[0].slice(0,140)+' Try refreshing.':'Live discovery unavailable. Try refreshing.');}
 try{
  const finalized=await pc.getBlock({blockTag:'finalized'});
  const [settle,cancel,rejected]=await Promise.all([proofCard('settlement',deployment.settledIntent,deployment.settledTx,finalized.number!),proofCard('cancellation',deployment.cancelledIntent,deployment.cancelledTx,finalized.number!),rejectedProof(finalized.number!)]);
  el('proofs').replaceChildren(settle,cancel,rejected);
 }catch{text('proofs','Finalized proof reads temporarily unavailable. Refresh to retry.');}
 finally{button.disabled=false;}
}
button.addEventListener('click',()=>void refresh());
void refresh();
