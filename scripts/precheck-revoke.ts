/** Read-only pre-write check for R1: chain, broadcaster nonce (latest vs pending), balances, and the exact revoke request contents. Sends nothing. */
import {readFile} from 'node:fs/promises';
import {formatEther,decodeAbiParameters,type Abi,type Address} from 'viem';
import {sepolia} from 'viem/chains';
import {getOfficialAddress} from '@bloxchain/sdk';
import {sepoliaClient,officialNetwork,uniswap} from '../src/adapters/bloxchain';
import {PUBLIC_SETUP as S} from '../src/setup/public-config';
import {functionDefs,revokeRequest,type SetupConfig} from '../src/setup/governed';
const c=sepoliaClient();const ev=JSON.parse(await readFile('evidence/governed-setup.json','utf8'));
const abi=async(f:string,n:string)=>JSON.parse(await readFile(`out/${f}/${n}.json`,'utf8')).abi as Abi;
const abis={registry:await abi('PolicyRegistry.sol','PolicyRegistry'),executor:await abi('ConsentExecutor.sol','ConsentExecutor')};
const {network}=officialNetwork();
const cfg={chain:sepolia,account:S.account,owner:S.owner,broadcaster:S.broadcaster,guardDefinitions:getOfficialAddress(network,'GuardControllerDefinitions'),rbacDefinitions:getOfficialAddress(network,'RuntimeRBACDefinitions'),uniswapFactory:uniswap.factory,uniswapRouter:uniswap.router,tokenIn:S.tokenIn,tokenOut:S.tokenOut,signers:S.signers} as unknown as SetupConfig;
const defs=functionDefs(cfg,{registry:ev.steps.registry.address as Address,executor:ev.steps.executor.address as Address},abis);
const r=revokeRequest(c as never,cfg,defs.filter(d=>d.label==='PolicyRegistry.enroll'));
const [chainId,latest,pending,bb]=await Promise.all([c.getChainId(),c.getTransactionCount({address:S.broadcaster,blockTag:'latest'}),c.getTransactionCount({address:S.broadcaster,blockTag:'pending'}),c.getBalance({address:S.broadcaster})]);
const [actions]=decodeAbiParameters([{type:'tuple[]',components:[{type:'uint8',name:'actionType'},{type:'bytes',name:'data'}]}],r.executionParams) as unknown as [{actionType:number;data:`0x${string}`}[]];
console.log(JSON.stringify({chainId,broadcasterNonceLatest:latest,broadcasterNoncePending:pending,noPending:latest===pending,broadcasterEth:formatEther(bb),target:r.target,executionSelector:r.executionSelector,operation:r.operation,actions:actions.map(a=>({type:a.actionType,data:a.data})),summary:r.summary},null,1));
