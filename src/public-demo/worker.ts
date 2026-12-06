import {handleMcp,MCP_VERSION} from './mcp';
import {auditGovernance} from './governance';
import {createPublicClient,fallback,http,parseAbi,parseEther,type Address,type PublicClient} from 'viem';
import {sepolia} from 'viem/chains';
import {ENS_NAMES} from '../ens/config';
import {resolveProvider} from '../ens/resolve';
import {PUBLIC_SETUP as S} from '../setup/public-config';
import {buildHard,candidates,intentIdFor,pools,readPolicies,SWAP} from '../swap/live';
import {uniswap} from '../swap/deployments';
import {readManifest} from './manifest';
import {MODEL,parseAgentRequest,modelChoices,validateRecommendation} from './agent';
declare const __DEMO_CONFIG__:{executor:Address;registry:Address};
type Env={ASSETS:{fetch(req:Request):Promise<Response>};AI?:{run(model:string,options:unknown):Promise<unknown>}};
const registryAbi=parseAbi(['function root(address account) view returns (bytes32)','function getPolicy(bytes32 id) view returns ((address signer,uint64 version,bool paused,uint256 maxInput,(address token,bool accepted,uint256 invoiceMinimum)[] terms,uint24[] allowedFees))']);
const nonceAbi=parseAbi(['function accountIntentNonce(address account) view returns (uint256)']);
const json=(body:unknown,status=200)=>Response.json(body,{status,headers:{'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}});
const client=()=>createPublicClient({chain:sepolia,ccipRead:false,transport:fallback([http('https://ethereum-sepolia-rpc.publicnode.com',{timeout:12000,retryCount:0}),http('https://sepolia.gateway.tenderly.co',{timeout:12000,retryCount:0})],{retryCount:0})}) as PublicClient;
async function route(req:Request,env:Env):Promise<Response>{
 const url=new URL(req.url);
 if(url.pathname==='/mcp'){
  const origin=req.headers.get('Origin');if(origin&&origin!==url.origin)return json({error:'Origin rejected'},403);
  if(req.method!=='POST')return new Response(null,{status:405,headers:{Allow:'POST'}});
  if(!req.headers.get('Content-Type')?.startsWith('application/json'))return json({error:'JSON required'},415);
  const version=req.headers.get('MCP-Protocol-Version');if(version&&version!==MCP_VERSION)return json({error:'Unsupported MCP protocol version'},400);
  const reader=req.body?.getReader();if(!reader)return json({error:'Missing request'},400);
  let size=0,body='';const d=new TextDecoder();for(;;){const v=await reader.read();if(v.done)break;size+=v.value.length;if(size>4096){await reader.cancel();return json({error:'Request too large'},413);}body+=d.decode(v.value,{stream:true});}body+=d.decode();
  let input;try{input=JSON.parse(body);}catch{return json({jsonrpc:'2.0',id:null,error:{code:-32700,message:'Parse error'}},400);}
  const result=await handleMcp(input,async(name,args)=>{
   if(name==='inspect_governance'){
    const pc=client();if(await pc.getChainId()!==11155111)throw Error('Wrong chain');const block=await pc.getBlock();const audit=await auditGovernance(pc,__DEMO_CONFIG__.executor,__DEMO_CONFIG__.registry,block.number);
    if((await pc.getBlock({blockNumber:block.number})).hash!==block.hash)throw Error('Chain changed');
    return {block:block.number.toString(),blockHash:block.hash,...audit};
   }
   const response=await route(new Request(new URL('/api/agent',url),{method:'POST',headers:{Origin:url.origin,'Content-Type':'application/json'},body:JSON.stringify(args)}),env);
   if(!response.ok)throw Error('Planning unavailable');return response.json();
  });
  return result.body===undefined?new Response(null,{status:result.status}):json(result.body,result.status);
 }
 if(url.pathname!=='/api/agent')return env.ASSETS.fetch(req);
 if(req.method!=='POST'||req.headers.get('Origin')!==url.origin||!req.headers.get('Content-Type')?.startsWith('application/json'))return json({error:'Same-origin JSON POST required'},403);
 if(!env.AI)return json({error:'AI binding unavailable; deterministic preview remains available'},503);
 let phase="request";
 try{
  const reader=req.body?.getReader();if(!reader)return json({error:'Missing request'},400);
  let body='',bytes=0;const decoder=new TextDecoder();
  for(;;){const r=await reader.read();if(r.done)break;bytes+=r.value.length;if(bytes>512){await reader.cancel();return json({error:'Request too large'},413);}body+=decoder.decode(r.value,{stream:true});}body+=decoder.decode();
  let input;try{input=parseAgentRequest(JSON.parse(body));}catch(e){return json({error:'Invalid bounded intent'},400);}
  const amount=parseEther(input.amount);if(amount<=0n||amount>SWAP.absoluteMaxInput)return json({error:'Amount outside immutable cap'},400);
  phase="network";
  const pc=client();
  if(await pc.getChainId()!==11155111)throw Error('Wrong chain');
  const block=await pc.getBlock();if(!block.hash||block.number===null)throw Error('No pinned block');
  phase="ENS discovery";
  const [treasury,supplier]=await Promise.all(ENS_NAMES.map(n=>resolveProvider(pc,n.name,{addr:n.addr,endpointRequired:n.endpointRequired},block.number)));
  if(treasury.status!=='OK'||supplier.status!=='OK'||!treasury.addr||!supplier.addr||!supplier.endpoint||treasury.blockHash!==block.hash||supplier.blockHash!==block.hash)throw Error('ENS identity mismatch');
  const [context,web]=await Promise.all(["agent-context","agent-endpoint[web]"].map(key=>pc.getEnsText({name:treasury.name,key,blockNumber:block.number})));
  if(!context||web!=="https://caelivren-supplier.pages.dev/")throw Error("Agent identity metadata mismatch");
  phase="manifest";
  const manifest=await readManifest(supplier.endpoint,supplier.addr,async (endpoint)=>{if(String(endpoint)!=="https://caelivren-supplier.pages.dev/manifest.json")throw Error("Unexpected manifest path");return env.ASSETS.fetch(new Request(new URL("/manifest.json",req.url)));});
  phase="policy and pool reads";
  const [poolMap,live,nonce]=await Promise.all([pools(pc,uniswap.factory,S.tokenIn,S.tokenOut,block.number),readPolicies(pc,__DEMO_CONFIG__.registry,registryAbi,treasury.addr,block.number),pc.readContract({address:__DEMO_CONFIG__.executor,abi:nonceAbi,functionName:'accountIntentNonce',args:[treasury.addr],blockNumber:block.number})]);
  phase="quotes";
  const {evaluated}=await candidates(pc,{chainId:11155111,executor:__DEMO_CONFIG__.executor,router:uniswap.router,quoter:uniswap.quoter,intentId:intentIdFor(11155111,__DEMO_CONFIG__.executor,treasury.addr,nonce),hard:buildHard(treasury.addr,supplier.addr,S.tokenIn,S.tokenOut,poolMap,block.timestamp),policies:live.policies,root:live.root,poolByFee:poolMap,tokenOut:S.tokenOut,amountIn:amount,fees:manifest.fees,block:{number:block.number,hash:block.hash,timestamp:block.timestamp}});
  if((await pc.getBlock({blockNumber:block.number})).hash!==block.hash)throw Error('Chain changed');
  const choices=modelChoices(evaluated);
  const trace={block:block.number.toString(),blockHash:block.hash,treasury:treasury.addr,supplier:supplier.addr,manifestDigest:manifest.digest,endpoint:supplier.endpoint,agentIdentity:{name:treasury.name,context,web},choices};
  if(!choices.length)return json({status:'no-eligible-plan',trace});
  phase="inference";
  const result=await env.AI.run(MODEL,{messages:[{role:'system',content:'You are a read-only supplier payment planning agent. Select exactly one supplied eligible id according to the requested objective. Never claim authorization, signing, settlement or guaranteed output. Return only JSON with keys id and reason (max 400 chars). Explain required exceptions using supplied facts.'},{role:'user',content:JSON.stringify({goal:input.goal,amount:input.amount,treasury:'caelivren-treasury.eth',supplier:'caelivren-supplier.eth',choices})}],max_tokens:220,temperature:0});
  phase="model validation";
  const recommendation=validateRecommendation((result as {response?:unknown})?.response,choices,input.goal);
  return json({status:'recommended',model:MODEL,recommendation,trace});
 }catch(e){return json({error:`Failed during ${phase}; ${phase==="manifest"&&e instanceof Error?e.message.slice(0,120):"no recommendation issued"}`},503);}
}
export default {fetch:route};
