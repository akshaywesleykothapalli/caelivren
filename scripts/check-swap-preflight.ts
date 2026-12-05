// Read-only P3 preflight on Sepolia: pools, quotes, balances and on-chain policy state. Writes evidence/P3-swap-preflight.json.
import {readFile,writeFile} from 'node:fs/promises';
import {createPublicClient,http,parseAbi,formatEther,formatUnits,zeroAddress,type Address} from 'viem';
import {sepolia} from 'viem/chains';
import {uniswap} from '../src/adapters/bloxchain';
import {PUBLIC_SETUP as S} from '../src/setup/public-config';
import {policyId} from '../src/protocol/hashes';
const c=createPublicClient({chain:sepolia,transport:http(process.env.SEPOLIA_RPC_URL||'https://ethereum-sepolia-rpc.publicnode.com')});
const ev=JSON.parse(await readFile('evidence/governed-setup.json','utf8'));const registry=ev.steps.registry.address as Address,executor=ev.steps.executor.address as Address;
const block=await c.getBlock();const at={blockNumber:block.number};
const erc=parseAbi(['function balanceOf(address) view returns(uint256)','function allowance(address,address) view returns(uint256)','function decimals() view returns(uint8)','function symbol() view returns(string)']);
const fac=parseAbi(['function getPool(address,address,uint24) view returns(address)']);
const quoter=parseAbi(['function quoteExactInputSingle((address tokenIn,address tokenOut,uint256 amountIn,uint24 fee,uint160 sqrtPriceLimitX96) p) returns(uint256,uint160,uint32,uint256)']);
const pool=parseAbi(['function liquidity() view returns(uint128)','function token0() view returns(address)','function token1() view returns(address)','function fee() view returns(uint24)']);
const regAbi=JSON.parse(await readFile('out/PolicyRegistry.sol/PolicyRegistry.json','utf8')).abi,exAbi=JSON.parse(await readFile('out/ConsentExecutor.sol/ConsentExecutor.json','utf8')).abi;
const amountIn=100_000_000_000_000n; // 0.0001 WETH = enrolled Treasury maxInput
const quotes=[];for(const fee of [500,3000]){const p=await c.readContract({address:uniswap.factory,abi:fac,functionName:'getPool',args:[S.tokenIn,S.tokenOut,fee],...at});if(p===zeroAddress){quotes.push({fee,pool:p,status:'NO_POOL'});continue;}
 const [liq,t0,t1,f]=await Promise.all(['liquidity','token0','token1','fee'].map(fn=>c.readContract({address:p,abi:pool,functionName:fn as never,...at})));
 try{const {result}=await c.simulateContract({address:uniswap.quoter,abi:quoter,functionName:'quoteExactInputSingle',args:[{tokenIn:S.tokenIn,tokenOut:S.tokenOut,amountIn,fee,sqrtPriceLimitX96:0n}],...at});quotes.push({fee,pool:p,token0:t0,token1:t1,poolFee:Number(f),liquidity:String(liq),amountIn:amountIn.toString(),quotedAmountOutUsdcUnits:result[0].toString(),quotedUsdc:formatUnits(result[0],6),status:'QUOTED'});}catch(e){quotes.push({fee,pool:p,liquidity:String(liq),status:'QUOTE_FAILED',detail:String((e as Error).message).slice(0,120)});}}
const bal=async(t:Address,a:Address)=>(await c.readContract({address:t,abi:erc,functionName:'balanceOf',args:[a],...at}));
const policies=[];for(const d of [1,2,3]){const id=policyId(S.account,d);const p=await c.readContract({address:registry,abi:regAbi,functionName:'getPolicy',args:[id],...at}) as any;policies.push({domain:['Treasury','Supplier','Security'][d-1],policyId:id,signer:p.signer,version:String(p.version),paused:p.paused,maxInput:String(p.maxInput),terms:p.terms.map((t:any)=>({token:t.token,accepted:t.accepted,invoiceMinimum:String(t.invoiceMinimum)})),allowedFees:p.allowedFees.map(Number)});}
const out={checkedAt:new Date().toISOString(),chainId:11155111,block:block.number.toString(),blockHash:block.hash,timestamp:String(block.timestamp),registry,executor,router:uniswap.router,factory:uniswap.factory,quoter:uniswap.quoter,tokenIn:S.tokenIn,tokenOut:S.tokenOut,quotes,
 balances:{ownerEth:formatEther(await c.getBalance({address:S.owner,...at})),broadcasterEth:formatEther(await c.getBalance({address:S.broadcaster,...at})),accountEth:formatEther(await c.getBalance({address:S.account,...at})),accountWeth:formatEther(await bal(S.tokenIn,S.account)),ownerWeth:formatEther(await bal(S.tokenIn,S.owner)),supplierUsdc:formatUnits(await bal(S.tokenOut,S.signers[1]),6)},
 allowances:{accountToExecutor:String(await c.readContract({address:S.tokenIn,abi:erc,functionName:'allowance',args:[S.account,executor],...at})),executorToRouter:String(await c.readContract({address:S.tokenIn,abi:erc,functionName:'allowance',args:[executor,uniswap.router],...at}))},
 registry_:{enrolled:await c.readContract({address:registry,abi:regAbi,functionName:'enrolled',args:[S.account],...at}),root:await c.readContract({address:registry,abi:regAbi,functionName:'root',args:[S.account],...at}),policies},
 executor_:{accountIntentNonce:String(await c.readContract({address:executor,abi:exAbi,functionName:'accountIntentNonce',args:[S.account],...at}))}};
await writeFile('evidence/P3-swap-preflight.json',JSON.stringify(out,null,2)+'\n');console.log(JSON.stringify(out,null,1));
