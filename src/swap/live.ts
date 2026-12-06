/**
 * Live Sepolia governed swap (P3). Deterministic plan construction from on-chain state; no fixtures.
 * The executor re-checks every bound on-chain; these helpers only build and pre-check what the owner reviews.
 */
import {decodeErrorResult,encodeAbiParameters,keccak256,parseAbi,zeroAddress,type Abi,type Address,type Hex,type PublicClient} from 'viem';
import {hashHard,hashPlan,hashQuote,policyId,swapData,labelHash} from '../protocol/hashes';
import {solve} from '../protocol/solver';
import type {Candidate,ConsentDelta,EvaluatedCandidate,HardConstraints,PolicySnapshot,QuoteEvidence,RequiredAtom,SettlementPlan} from '../protocol/types';

/** Demo objective: pay the ENS-resolved supplier an invoice of at least 6 test USDC from WETH held by the governed account. */
export const SWAP={
 amountIn:150_000_000_000_000n,        // 0.00015 WETH: above the enrolled Treasury maxInput (0.0001), so Treasury consent is required
 absoluteMaxInput:200_000_000_000_000n, // immutable cap registered with the intent
 invoiceMinUsdc:6_000_000n,             // immutable output floor (6 USDC, 6 decimals)
 slippageBps:100n,                      // minAmountOut = quote * 99%
 fees:[500,3000] as const,
 hardTtl:3n*3600n,                      // intent deadline
 planTtl:1500n,                         // plan deadline after the fresh quote (25 min)
 deltaWindow:840n,                      // contract caps a delta window at 900 s
} as const;

const factoryAbi=parseAbi(['function getPool(address,address,uint24) view returns(address)']);
const quoterAbi=parseAbi(['function quoteExactInputSingle((address tokenIn,address tokenOut,uint256 amountIn,uint24 fee,uint160 sqrtPriceLimitX96) p) returns(uint256,uint160,uint32,uint256)']);
type RawPolicy={signer:Address;version:bigint;paused:boolean;maxInput:bigint;terms:readonly {token:Address;accepted:boolean;invoiceMinimum:bigint}[];allowedFees:readonly number[]};

export async function readPolicies(pc:PublicClient,registry:Address,registryAbi:Abi,account:Address,blockNumber:bigint):Promise<{policies:PolicySnapshot;root:Hex}>{
 const get=async(d:number)=>pc.readContract({address:registry,abi:registryAbi,functionName:'getPolicy',args:[policyId(account,d)],blockNumber}) as Promise<RawPolicy>;
 const [t,s,x,root]=await Promise.all([get(1),get(2),get(3),pc.readContract({address:registry,abi:registryAbi,functionName:'root',args:[account],blockNumber}) as Promise<Hex>]);
 return {root,policies:{account,
  treasury:{signer:t.signer,version:t.version,paused:t.paused,maxInput:t.maxInput},
  supplier:{signer:s.signer,version:s.version,paused:s.paused,terms:s.terms.map(v=>({token:v.token,accepted:v.accepted,invoiceMinimum:v.invoiceMinimum}))},
  security:{signer:x.signer,version:x.version,paused:x.paused,allowedFees:x.allowedFees.map(Number)}}};
}

export async function pools(pc:PublicClient,factory:Address,tokenIn:Address,tokenOut:Address,blockNumber:bigint){
 const out:Record<number,Address>={};
 for(const fee of SWAP.fees){const p=await pc.readContract({address:factory,abi:factoryAbi,functionName:'getPool',args:[tokenIn,tokenOut,fee],blockNumber});if(p===zeroAddress)throw new Error(`No Uniswap pool for fee ${fee}`);out[fee]=p;}
 return out;
}

export function buildHard(account:Address,recipient:Address,tokenIn:Address,tokenOut:Address,poolByFee:Record<number,Address>,now:bigint):HardConstraints{
 const ps=Object.values(poolByFee).sort((a,b)=>a.toLowerCase()<b.toLowerCase()?-1:1);
 return {account,recipient,tokenIn,absoluteMaxInput:SWAP.absoluteMaxInput,deadline:now+SWAP.hardTtl,outputs:[{token:tokenOut,minAmount:SWAP.invoiceMinUsdc}],fees:[...SWAP.fees],pools:ps};
}

export const intentIdFor=(chainId:number,executor:Address,account:Address,nonce:bigint):Hex=>keccak256(encodeAbiParameters([{type:'uint256'},{type:'address'},{type:'address'},{type:'uint256'}],[BigInt(chainId),executor,account,nonce]));

/** Fresh quotes for every allowed fee at one pinned block; candidates are evaluated by the deterministic solver. */
export async function candidates(pc:PublicClient,o:{chainId:number;executor:Address;router:Address;quoter:Address;intentId:Hex;hard:HardConstraints;policies:PolicySnapshot;root:Hex;poolByFee:Record<number,Address>;tokenOut:Address;amountIn?:bigint;fees?:readonly number[];block?:{number:bigint;hash:Hex;timestamp:bigint}}):Promise<{block:{number:bigint;hash:Hex;timestamp:bigint};evaluated:EvaluatedCandidate[]}>{
 const b=o.block??await pc.getBlock();if(b.number===null||b.hash===null)throw new Error('pending block');
 const amountIn=o.amountIn??SWAP.amountIn,fees=o.fees??SWAP.fees;
 const deadline=b.timestamp+SWAP.planTtl;if(deadline>o.hard.deadline)throw new Error('Intent deadline too close; register a new intent.');
 const list:Candidate[]=[];
 for(const fee of fees){if(!o.poolByFee[fee])continue;
  const {result}=await pc.simulateContract({address:o.quoter,abi:quoterAbi,functionName:'quoteExactInputSingle',args:[{tokenIn:o.hard.tokenIn,tokenOut:o.tokenOut,amountIn,fee,sqrtPriceLimitX96:0n}],blockNumber:b.number});
  const quote:QuoteEvidence={pool:o.poolByFee[fee],amountIn,quotedAmountOut:result[0],blockNumber:b.number,blockHash:b.hash,validUntil:deadline};
  const minAmountOut=result[0]*(10_000n-SWAP.slippageBps)/10_000n;
  const plan:SettlementPlan={intentId:o.intentId,account:o.hard.account,recipient:o.hard.recipient,tokenIn:o.hard.tokenIn,tokenOut:o.tokenOut,amountIn,minAmountOut,fee,sqrtPriceLimitX96:0n,router:o.router,pool:o.poolByFee[fee],callDataHash:'0x',policyRoot:o.root,hardConstraintsHash:hashHard(o.hard),quoteHash:hashQuote(quote),quoteBlock:b.number,deadline,planNonce:labelHash(`caelivren-live-${o.intentId}-${fee}-${b.number}`)};
  plan.callDataHash=keccak256(swapData(plan));
  list.push({id:`${o.tokenOut.slice(0,6).toLowerCase()}-fee-${fee}`,title:`${fee/10_000}% pool → ${o.tokenOut.slice(0,6)}…${o.tokenOut.slice(-4)}`,plan,quote,estimatedGas:result[3]});
 }
 return {block:{number:b.number,hash:b.hash,timestamp:b.timestamp},evaluated:solve(list,o.hard,o.policies)};
}

/** Picks the non-dominated eligible candidate with the fewest authorities, then the best output. */
export function select(evaluated:EvaluatedCandidate[]):EvaluatedCandidate|null{
 const ok=evaluated.filter(c=>c.paretoStatus==='NONDOMINATED');
 const auth=(c:EvaluatedCandidate)=>new Set(c.required.map(r=>r.authority.toLowerCase())).size;
 return ok.sort((a,b)=>auth(a)-auth(b)||(b.quote.quotedAmountOut>a.quote.quotedAmountOut?1:-1))[0]??null;
}

export function deltaFor(atom:RequiredAtom,plan:SettlementPlan,chainId:number,executor:Address,now:bigint,nonce:bigint):ConsentDelta{
 const validUntil=now+SWAP.deltaWindow<plan.deadline?now+SWAP.deltaWindow:plan.deadline;
 return {...atom,planHash:hashPlan(plan,chainId,executor),nonce,validAfter:now-60n,validUntil};
}

/** eth_call settle as the governed account; returns the decoded custom error name, or 'OK'. Read-only. */
export async function simulateSettle(pc:PublicClient,executor:Address,executorAbi:Abi,account:Address,args:readonly unknown[],blockNumber?:bigint):Promise<string>{
 try{await pc.simulateContract({account,address:executor,abi:executorAbi,functionName:'settle',args:args as unknown[],blockNumber});return 'OK';}
 catch(e){let d:unknown=e;while(d&&typeof d==='object'&&!('data' in d&&typeof (d as {data?:unknown}).data==='string')&&'cause' in d)d=(d as {cause:unknown}).cause;
  const data=(d as {data?:Hex})?.data;if(data&&data.length>=10){try{return decodeErrorResult({abi:executorAbi,data}).errorName;}catch{return `revert ${data.slice(0,10)}`;}}
  const name=(e as {cause?:{data?:{errorName?:string}}}).cause?.data?.errorName;return name??`error: ${String((e as Error).message).slice(0,100)}`;}
}
