import {parseEther,parseUnits,parseAbi,type Address} from 'viem';
import {ctx,rpc} from './context';
import {ApiError} from './errors';
import {inspectSupplier} from './suppliers';
import {buildHard,candidates,intentIdFor,pools,readPolicies} from '../swap/live';
import {solve} from '../protocol/solver';
import {sampleInputs} from '../protocol/optimization';
import {hashPlan} from '../protocol/hashes';
export async function optimize(input:{minimum:string;maximum:string;floor:string;account?:Address;supplierName?:string}){
 if(!/^0\.\d{1,18}$/.test(input.minimum)||!/^0\.\d{1,18}$/.test(input.maximum)||!/^\d{1,3}(?:\.\d{1,6})?$/.test(input.floor))throw new ApiError('INVALID_SCHEMA','Specify exact WETH bounds and test USDC floor.');
 let samples:bigint[];const floor=parseUnits(input.floor,6);
 try{samples=sampleInputs(parseEther(input.minimum),parseEther(input.maximum));if(floor<6_000_000n||floor>100_000_000n)throw Error();}catch{throw new ApiError('OUT_OF_BOUNDS','Search must stay within 0.0002 WETH and a 6–100 USDC floor.');}
 const c=ctx(),account=input.account??c.account,supplier=await inspectSupplier(input.supplierName??'caelivren-supplier.eth',account);if(!supplier.supplierSignerMatch)throw new ApiError('HARD_CONSTRAINT','Supplier does not match the enrolled supplier authority.');const block=await rpc(()=>c.pc.getBlock({blockNumber:BigInt(supplier.block)}));
 if(block.hash!==supplier.blockHash)throw new ApiError('RPC_UNAVAILABLE','Pinned block changed.',true);
 const [poolMap,policy,nonce]=await Promise.all([rpc(()=>pools(c.pc,c.uniswap.factory,c.tokenIn,c.tokenOut,block.number)),rpc(()=>readPolicies(c.pc,c.registry,c.registryAbi,account,block.number)),rpc(()=>c.pc.readContract({address:c.executor,abi:parseAbi(['function accountIntentNonce(address account) view returns(uint256)']),functionName:'accountIntentNonce',args:[account],blockNumber:block.number}))]);
 const hard={...buildHard(account,supplier.address,c.tokenIn,c.tokenOut,poolMap,block.timestamp),absoluteMaxInput:samples.at(-1)!,outputs:[{token:c.tokenOut,minAmount:floor}]};
 const fees=[500,3000].filter(f=>!supplier.manifest.acceptedFeeTiers||supplier.manifest.acceptedFeeTiers.includes(f));
 if(!fees.length||!supplier.manifest.acceptedOutputTokens.some(t=>t.toLowerCase()===c.tokenOut.toLowerCase()))throw new ApiError('HARD_CONSTRAINT','Supplier does not accept supported routes.');
 const evaluated=[];const failures:string[]=[];
 for(const amount of samples){try{const v=await candidates(c.pc,{chainId:11155111,executor:c.executor,router:c.uniswap.router,quoter:c.uniswap.quoter,intentId:intentIdFor(11155111,c.executor,account,nonce),hard,policies:policy.policies,root:policy.root,poolByFee:poolMap,tokenOut:c.tokenOut,amountIn:amount,fees,block:{number:block.number,hash:block.hash!,timestamp:block.timestamp}});evaluated.push(...v.evaluated.map(x=>({...x,id:x.id+'-'+amount})));}catch{failures.push(amount.toString());}}
 if((await rpc(()=>c.pc.getBlock({blockNumber:block.number}))).hash!==block.hash)throw new ApiError('RPC_UNAVAILABLE','Chain changed.',true);
 const rows=solve(evaluated,hard,policy.policies).map(x=>({amount:x.plan.amountIn.toString(),fee:x.plan.fee,quote:x.quote.quotedAmountOut.toString(),minimum:x.plan.minAmountOut.toString(),authorities:new Set(x.required.map(a=>a.authority.toLowerCase())).size,status:x.paretoStatus,rejections:x.hardRejections,planHash:hashPlan(x.plan,11155111,c.executor)}));
 return {block:block.number.toString(),complete:failures.length===0,failures,rows,notice:'Unregistered preview across at most five amount samples and two fee tiers. No global optimum, consent or execution.'};
}
