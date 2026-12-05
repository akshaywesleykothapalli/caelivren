// Read-only ENSv2 Sepolia check. Sources: https://docs.ens.domains/learn/deployments and /web/ensv2-readiness (read 2026-12-05).
// Writes evidence/ensv2-preflight.json. Sends no transactions.
import {writeFile} from 'node:fs/promises';
import {keccak256,parseAbi,getAddress,formatUnits,type Address,type Hex} from 'viem';
import {normalize} from 'viem/ens';
import {sepoliaClient} from '../src/adapters/bloxchain';
import {PUBLIC_SETUP} from '../src/setup/public-config';
const V2={RootRegistry:'0xb458d6a3a77919449d03e7a6903c26827c1ec43f',ETHRegistry:'0xd4ebcbbdf463c9c45784603db0ddd499bc44a8b4',ETHRegistrar:'0xf633e7fc17e2bbe0d0965d18ec1821dcb754a3d3',UniversalResolverV2:'0x24e1d8e068620b647ca097f961a61055f4f42d72',UpgradableUniversalResolverProxy:'0xeEeEEEeE14D718C2B47D9923Deab1335E144EeEe',PublicResolverV2:'0xdc4a563d00f5c3012b699794eb9e13a561be386f'} as const;
const TOKENS={CircleUSDC:'0x1c7D4B196Cb0C7B01d743Fbc6116a902379C7238',TestUSDC:'0x16f95d91dba7da3aca778ec053df0ff6c6a8aa8e',TestDAI:'0x278053acc97888e63ec81c80fec641bf0bf19664',MockUSDC:'0x240b0316df57887dbbe58b586508b19e633a14aa',MockDAI:'0xf6fac8a58a0be13b9197f27c41b73162fe32572b'} as const;
const LABELS=(process.argv[2]??'caelivren-supplier,caelivren-treasury').split(',');
const c=sepoliaClient();const block=await c.getBlock();const bn=block.number;
const out:Record<string,any>={checkedAt:new Date().toISOString(),chainId:await c.getChainId(),block:bn.toString(),blockHash:block.hash,sources:['https://docs.ens.domains/learn/deployments','https://docs.ens.domains/web/ensv2-readiness/'],contracts:{},universalResolverProxyImpl:null,readinessNames:{},tokens:{},labels:{}};
for(const [k,a] of Object.entries(V2)){const code=await c.getCode({address:a as Address,blockNumber:bn});out.contracts[k]={address:getAddress(a),bytes:code?(code.length-2)/2:0,codeHash:code&&code!=='0x'?keccak256(code):null};}
const slot=await c.getStorageAt({address:V2.UpgradableUniversalResolverProxy,slot:'0x360894a13ba1a3210667c828492db98dca3e2076cc3735a920a3ca505d382bbc',blockNumber:bn});
out.universalResolverProxyImpl=slot?getAddress('0x'+slot.slice(26)):null;
for(const [name,expect] of [['ur.integration-tests.eth','0x2222222222222222222222222222222222222222'],['test.offchaindemo.eth','0x779981590E7Ccc0CFAe8040Ce7151324747cDb97']] as const){try{const a=await c.getEnsAddress({name:normalize(name),blockNumber:bn});out.readinessNames[name]={address:a,expected:expect,pass:a?.toLowerCase()===expect.toLowerCase()};}catch(e){out.readinessNames[name]={error:String((e as Error).message).slice(0,160)};}}
const erc=parseAbi(['function balanceOf(address) view returns(uint256)','function decimals() view returns(uint8)','function symbol() view returns(string)']);
const holders={owner:PUBLIC_SETUP.owner,broadcaster:PUBLIC_SETUP.broadcaster};
for(const [k,t] of Object.entries(TOKENS)){try{const [d,s]=await Promise.all([c.readContract({address:t as Address,abi:erc,functionName:'decimals'}),c.readContract({address:t as Address,abi:erc,functionName:'symbol'})]);const bal:Record<string,string>={};for(const [h,a] of Object.entries(holders))bal[h]=formatUnits(await c.readContract({address:t as Address,abi:erc,functionName:'balanceOf',args:[a]}),d);out.tokens[k]={address:getAddress(t),symbol:s,decimals:d,balances:bal};}catch(e){out.tokens[k]={address:t,error:String((e as Error).message).slice(0,120)};}}
const reg=parseAbi(['function isAvailable(string) view returns(bool)','function getRegisterPrice(string,uint64,address) view returns(uint256,uint256)','function isPaymentToken(address) view returns(bool)']);
for(const [k,t] of Object.entries(TOKENS)){try{out.tokens[k].acceptedByRegistrar=await c.readContract({address:V2.ETHRegistrar,abi:reg,functionName:'isPaymentToken',args:[t as Address]});}catch(e){out.tokens[k].acceptedByRegistrar='unreadable: '+String((e as Error).message).slice(0,80);}}
for(const l of LABELS){const r:Record<string,unknown>={};try{r.available=await c.readContract({address:V2.ETHRegistrar,abi:reg,functionName:'isAvailable',args:[l]});}catch(e){r.available='unreadable: '+String((e as Error).message).slice(0,100);}
 try{const [base,prem]=await c.readContract({address:V2.ETHRegistrar,abi:reg,functionName:'getRegisterPrice',args:[l,31_536_000n,TOKENS.CircleUSDC]});r.oneYearCircleUSDC={base:formatUnits(base,6),premium:formatUnits(prem,6)};}catch(e){r.oneYearCircleUSDC='unreadable: '+String((e as Error).message).slice(0,100);}
 try{r.resolves=await c.getEnsAddress({name:normalize(l+'.eth'),blockNumber:bn});}catch(e){r.resolves='error: '+String((e as Error).message).slice(0,80);}
 out.labels[l+'.eth']=r;}
await writeFile('evidence/ensv2-preflight.json',JSON.stringify(out,null,2)+'\n');console.log(JSON.stringify(out,null,2));
