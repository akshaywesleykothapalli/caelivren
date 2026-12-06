import {parseHandoff,parseLanguageIntent,type LanguageDraft} from '../protocol/intent-language';
import {auditGovernance} from './governance';
import {readManifest} from './manifest';
import {createPublicClient,decodeEventLog,fallback,formatEther,formatUnits,http,parseAbi,parseEther,type Address,type Hex,type PublicClient} from 'viem';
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
const amountField=el('amount') as HTMLInputElement;
const ask=el('ask-agent') as HTMLButtonElement;
const goalField=el('agent-goal') as HTMLSelectElement;
let revision=0,agentRevision=0;
function invalidatePreview(){revision++;agentRevision++;el('handoff-wrap').hidden=true;el('plans').replaceChildren(node('p','Input changed. Refresh to calculate new alternatives.','empty'));text('candidate-count','STALE');text('block','Refresh required');text('policy','Refresh required for current policies.');text('liquidity-rows','Refresh required for a pinned pool snapshot.');text('governance-state','Refresh required for a pinned permission snapshot.');el('governance-rows').replaceChildren();text('agent-result','Input changed. Ask the agent again for this amount.');el('agent-result').className='agent-result';el('state').className='status pending';text('state','Input changed. Refresh live discovery before comparing alternatives.');}
amountField.addEventListener('input',invalidatePreview);goalField.addEventListener('change',()=>{agentRevision++;el('handoff-wrap').hidden=true;text('agent-result','Objective changed. Ask the agent again.');el('agent-result').className='agent-result';});
function node<K extends keyof HTMLElementTagNameMap>(tag:K,content:string,css?:string){const n=document.createElement(tag);n.textContent=content;if(css)n.className=css;return n;}
function link(label:string,url:string){const a=node('a',label);a.href=url;a.target='_blank';a.rel='noopener noreferrer';return a;}

function renderPlan(c:EvaluatedCandidate,selected:boolean){
 const card=node('article','',selected?'card selected':'card');
 card.append(node('h3',`${c.plan.fee/10000}% Uniswap pool`),node('span',selected?'Selected · '+c.paretoStatus:c.paretoStatus,'tag'),node('p',formatUnits(c.quote.quotedAmountOut,6)+' USDC','quote'),node('p',`Minimum ${formatUnits(c.plan.minAmountOut,6)} USDC · ${c.required.length} exact exception(s)`,'summary'));
 const atoms=node('div','','atoms');if(c.hardRejections.length)atoms.append(node('p','Ineligible: '+c.hardRejections.join(', ')));
 else if(!c.required.length)atoms.append(node('p','No policy exceptions required.'));
 else for(const a of c.required)atoms.append(node('p',a.kind===1?`Treasury: ${formatEther(a.oldValue)}  to  ${formatEther(a.newValue)} WETH`:a.kind===2?'Supplier: accept the output asset':`Security: permit fee tier ${a.newValue}`));
 card.append(atoms);return card;
}
async function proofCard(kind:'settlement'|'cancellation',id:Hex,hash:Hex,finalized:bigint){
 const [receipt,status]=await Promise.all([pc.getTransactionReceipt({hash}),pc.readContract({address:deployment.executor,abi:executorAbi,functionName:'status',args:[id],blockNumber:finalized})]);
 if(receipt.status!=='success'||receipt.blockNumber>finalized||(await pc.getBlock({blockNumber:receipt.blockNumber})).hash!==receipt.blockHash)throw Error('Historical receipt not finalized.');
 const event=receipt.logs.filter(l=>l.address.toLowerCase()===deployment.executor.toLowerCase()).flatMap(l=>{try{return [decodeEventLog({abi:executorAbi,data:l.data,topics:l.topics})]}catch{return []}}).find(e=>kind==='settlement'?e.eventName==='IntentSettled'&&e.args.intentId===id:e.eventName==='IntentCancelled'&&e.args.intentId===id);
 if(!event||Number(status)!==(kind==='settlement'?2:3))throw Error('Historical receipt and status mismatch.');
 const card=node('div','','proof-card');card.append(node('h3',kind==='settlement'?'Settled':'Cancelled'),node('p',event.eventName==='IntentSettled'?`${formatUnits(event.args.amountOut,6)} test USDC delivered`:'Existing intent cannot settle.'),node('p',`Block ${receipt.blockNumber}`,'muted'),link('Verified receipt ',`https://sepolia.etherscan.io/tx/${hash}`));return card;
}
async function rejectedProof(finalized:bigint){
 const receipt=await pc.getTransactionReceipt({hash:deployment.rejectedTx});
 if(receipt.status!=='reverted'||receipt.blockNumber>finalized||receipt.to?.toLowerCase()!==S.account.toLowerCase()||receipt.from.toLowerCase()!==S.owner.toLowerCase()||(await pc.getBlock({blockNumber:receipt.blockNumber})).hash!==receipt.blockHash)throw Error('Account-layer rejection receipt mismatch.');
 const card=node('div','','proof-card');card.append(node('h3','Rejected'),node('p','Owner submission without the broadcaster role reverted.'),node('p',`Block ${receipt.blockNumber}`,'muted'),link('Verified receipt ',`https://sepolia.etherscan.io/tx/${deployment.rejectedTx}`));return card;
}
async function refresh(){
 const requestRevision=++revision;button.disabled=true;amountField.disabled=true;
 const valid=()=>revision===requestRevision;
 el('state').className='status';text('state','Reading live Sepolia identities and policies…');
 el('plans').replaceChildren(node('p','Reading live alternatives…','empty'));text('candidate-count','—');text('agent-context','Resolving agent-context…');text('agent-endpoint','—');text('liquidity-rows','Loading pool state…');text('governance-state','Reading permissions…');el('governance-rows').replaceChildren();text('proofs','Verifying finalized receipts…');text('block','—');text('treasury','—');text('supplier','—');text('manifest','—');text('endpoint','—');(el('endpoint') as HTMLAnchorElement).removeAttribute('href');text('policy','Waiting for current policies.');
 try{
  if(await pc.getChainId()!==11155111)throw Error('RPC returned the wrong network.');
  const input=amountField.value;
  if(!/^0\.\d{1,18}$/.test(input))throw Error('Enter a valid decimal WETH amount.');
  const amountIn=parseEther(input);if(amountIn<=0n||amountIn>SWAP.absoluteMaxInput)throw Error('Amount must stay within the immutable 0.0002 WETH maximum.');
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
  if(!valid())return;
  const selected=select(evaluated);
  el('plans').replaceChildren(...evaluated.map(c=>renderPlan(c,selected?.id===c.id)));
  text('candidate-count',evaluated.length+' LIVE CANDIDATES');
  text('state','Live discovery complete. Quotes and policy exceptions are preview-only.');
  try{
   const [context,web]=await Promise.all(['agent-context','agent-endpoint[web]'].map(key=>pc.getEnsText({name:ENS_NAMES[0].name,key,blockNumber:block.number})));
   if(!context||web!=='https://caelivren-supplier.pages.dev/')throw Error('Metadata mismatch');
   text('agent-context',context);text('agent-endpoint',web);
  }catch{text('agent-context','Live agent metadata unavailable.');text('agent-endpoint','—');}
  try{
   const audit=await auditGovernance(pc,deployment.executor,deployment.registry,block.number);
   if((await pc.getBlock({blockNumber:block.number})).hash!==block.hash)throw Error('Chain changed');
   text('governance-state',audit.pass?'Verified: owner sign-only, broadcaster execute-only; enrollment revoked.':'Permission mismatch — do not treat this as authorized.');
   el('governance-rows').replaceChildren(...audit.rows.map(r=>{const tr=node('tr','');const name=node('td',r.label);name.append(node('small',r.selector));const target=node('td','');for(const a of r.targets){const l=link(a.slice(0,8)+'…'+a.slice(-5),`https://sepolia.etherscan.io/address/${a}`);l.title=a;target.append(l,node('br',''));}tr.append(name,node('td',r.owner.length?r.owner.join(',')+(r.owner[0]===8?' · Sign only':''):'None'),node('td',r.broadcaster.length?r.broadcaster.join(',')+(r.broadcaster[0]===64?' · Execute only':''):'None'),target,node('td',r.pass?'PASS':'MISMATCH',r.pass?'pass':'fail'));return tr;}));
  }catch{text('governance-state','Live account permissions unavailable. Refresh to retry.');el('governance-rows').replaceChildren();}
  try{
   const poolAbi=parseAbi(['function liquidity() view returns (uint128)','function slot0() view returns (uint160,int24,uint16,uint16,uint16,uint8,bool)']);
   const stats=await Promise.all(Object.entries(poolMap).map(async ([fee,address])=>{const [liquidity,slot]=await Promise.all([pc.readContract({address,abi:poolAbi,functionName:'liquidity',blockNumber:block.number}),pc.readContract({address,abi:poolAbi,functionName:'slot0',blockNumber:block.number})]);return {fee,address,liquidity,tick:slot[1],unlocked:slot[6]};}));
   if((await pc.getBlock({blockNumber:block.number})).hash!==block.hash)throw Error('Chain changed');
   el('liquidity-rows').replaceChildren(...stats.map(r=>{const card=node('article','','data-card');const address=link(r.address,`https://sepolia.etherscan.io/address/${r.address}`);address.className='mono';const dl=node('dl','');for(const [key,value] of [['Active liquidity',r.liquidity.toString()],['Tick',String(r.tick)],['Pool state',r.unlocked?'Unlocked':'Locked']])dl.append(node('dt',key),node('dd',value));card.append(node('h3',`${Number(r.fee)/10000}% fee pool`),address,dl);return card;}));
  }catch{text('liquidity-rows','Pool state unavailable. Refresh to retry.');}
 }catch(error){el('plans').replaceChildren(node('p','No verified current preview. Correct the input or refresh.','empty'));text('agent-context','No current verified ENS context. Refresh.');text('liquidity-rows','No current verified pool data.');text('governance-state','No current verified permissions.');el('state').className='status error';text('state',error instanceof Error?error.message.split('\n')[0].slice(0,140)+' Try refreshing.':'Live discovery unavailable. Try refreshing.');}
 try{
  const finalized=await pc.getBlock({blockTag:'finalized'});
  const [settle,cancel,rejected]=await Promise.all([proofCard('settlement',deployment.settledIntent,deployment.settledTx,finalized.number!),proofCard('cancellation',deployment.cancelledIntent,deployment.cancelledTx,finalized.number!),rejectedProof(finalized.number!)]);
  el('proofs').replaceChildren(settle,cancel,rejected);
 }catch{text('proofs','Finalized proof reads temporarily unavailable. Refresh to retry.');}
 finally{button.disabled=false;amountField.disabled=false;}
}
button.addEventListener('click',()=>void refresh());
void refresh();

ask.addEventListener('click',async()=>{
 const request=++agentRevision;el('handoff-wrap').hidden=true;const amount=amountField.value,goal=goalField.value;ask.disabled=true;el('agent-result').className='agent-result';text('agent-result','Resolving ENS, fetching supplier terms, reading live pools and requesting inference…');
 try{
 const r=await fetch('/api/agent',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({amount,goal}),signal:AbortSignal.timeout(90000)});
 const v=await r.json();if(request!==agentRevision)return;if(!r.ok)throw Error(v.error??'AI unavailable');
 if(v.status==='no-eligible-plan'){text('agent-result','No eligible plan at block '+v.trace.block);return;}
 text('agent-result',`Input: ${amount} WETH · ${goal==='fewest-authorities'?'Fewest authorities':'Highest output'}
${v.model} · pinned block ${v.trace.block}
ENS supplier: ${v.trace.supplier}
Manifest: ${v.trace.manifestDigest}
Recommended fee: ${v.recommendation.fee/10000}% · ${v.recommendation.authorityCount} authorities
AI rationale (advisory): ${v.recommendation.reason}
No authorization, signature or transaction created.`);
 const draft=parseHandoff(JSON.stringify({version:1,supplier:ENS_NAMES[1].name,amount,goal,fee:v.recommendation.fee,block:v.trace.block}));(el('handoff') as HTMLTextAreaElement).value=JSON.stringify(draft);el('handoff-wrap').hidden=false;
 }catch(e){if(request===agentRevision){el('agent-result').className='agent-result error';text('agent-result',e instanceof Error?e.message:'AI unavailable');}}finally{ask.disabled=false;}
});

const instruction=el('intent-text') as HTMLTextAreaElement,apply=el('apply-intent') as HTMLButtonElement;
let reviewed:LanguageDraft|null=null;
instruction.addEventListener('input',()=>{reviewed=null;apply.disabled=true;text('intent-review','Instruction changed. Review the proposal again.');});
el('parse-intent').addEventListener('click',()=>{
 reviewed=null;apply.disabled=true;try{const draft=parseLanguageIntent(instruction.value);reviewed=draft;apply.disabled=false;text('intent-review',`Review only · Ethereum Sepolia
Supplier: ${draft.supplier}
Exact input: ${draft.amount} WETH · output USDC
Objective: ${draft.goal==='highest-output'?'Highest output':'Fewest authorities'}
No intent registered, no signature and no transaction created.`);}catch(e){text('intent-review',e instanceof Error?e.message:'Unsupported proposal.');}
});
apply.addEventListener('click',()=>{if(!reviewed||amountField.disabled)return;amountField.value=reviewed.amount;goalField.value=reviewed.goal;invalidatePreview();text('intent-review','Reviewed proposal applied to preview. Refresh live discovery, then ask the AI agent. No intent registered.');});

el('copy-handoff').addEventListener('click',async()=>{try{await navigator.clipboard.writeText((el('handoff') as HTMLTextAreaElement).value);text('handoff-status','Copied. Paste into local wallet workspace.');}catch{text('handoff-status','Select and copy the advisory JSON manually.');}});
