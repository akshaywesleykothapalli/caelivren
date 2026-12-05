/** Server-side chain context: verified deployment addresses from evidence, compiled ABIs, Sepolia client. */
import {readFileSync} from 'node:fs';
import {getAddress,type Abi,type Address,type PublicClient} from 'viem';
import {sepoliaClient,uniswap} from '../adapters/bloxchain';
import {PUBLIC_SETUP} from '../setup/public-config';
import {ApiError} from './errors';
export const CHAIN_ID=11155111;
type Ctx={pc:PublicClient;executor:Address;registry:Address;executorAbi:Abi;registryAbi:Abi;deployBlock:bigint;account:Address;signers:readonly [Address,Address,Address];tokenIn:Address;tokenOut:Address;uniswap:typeof uniswap};
let cached:Ctx|null=null;
export function ctx():Ctx{
 if(cached)return cached;
 const j=(b:Buffer|string)=>JSON.parse(String(b));
 const ev=j(readFileSync('evidence/governed-setup.json'));
 if(ev.steps?.registry?.status!=='PASS'||ev.steps?.executor?.status!=='PASS')throw new ApiError('GOVERNANCE_UNAVAILABLE','Verified deployments are not recorded.');
 cached={pc:sepoliaClient() as PublicClient,executor:getAddress(ev.steps.executor.address),registry:getAddress(ev.steps.registry.address),
  executorAbi:j(readFileSync('out/ConsentExecutor.sol/ConsentExecutor.json')).abi,registryAbi:j(readFileSync('out/PolicyRegistry.sol/PolicyRegistry.json')).abi,
  deployBlock:BigInt(ev.steps.executor.blockNumber),account:PUBLIC_SETUP.account,signers:PUBLIC_SETUP.signers,tokenIn:PUBLIC_SETUP.tokenIn,tokenOut:PUBLIC_SETUP.tokenOut,uniswap};
 return cached;
}
/** Test hook. */
export function setCtxForTests(c:Ctx|null){cached=c;}
export async function rpc<T>(fn:()=>Promise<T>):Promise<T>{try{return await fn();}catch(e){if(e instanceof ApiError)throw e;throw new ApiError('RPC_UNAVAILABLE','Sepolia RPC request failed. Retry shortly.',true);}}
