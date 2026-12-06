import {NextResponse} from 'next/server';
import {readFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {getOfficialAddress} from '@bloxchain/sdk';
import {officialNetwork,uniswap} from '@/src/adapters/bloxchain';
import {inspectTreasury} from '@/src/server/treasury-config';
import {PUBLIC_SETUP} from '@/src/setup/public-config';
export const runtime='nodejs';
export const dynamic='force-dynamic';
// Public configuration for the governed swap panel: verified registry/executor addresses from evidence and ABIs. No secrets.
export async function GET(req:Request){
 try{
  const ev=JSON.parse(await readFile(resolve(process.cwd(),'evidence/governed-setup.json'),'utf8'));
  if(ev.steps?.registry?.status!=='PASS'||ev.steps?.executor?.status!=='PASS'||ev.steps?.enroll6c?.status!=='PASS')throw new Error('Governed setup evidence incomplete; finish panel 03 first.');
  const abi=async(f:string,n:string)=>({abi:JSON.parse(await readFile(resolve(process.cwd(),`out/${f}/${n}.json`),'utf8')).abi});
  const {network}=officialNetwork();
  const requested=new URL(req.url).searchParams.get("account");
  const scope=requested?await inspectTreasury(requested):await inspectTreasury(PUBLIC_SETUP.account);
  return NextResponse.json({...PUBLIC_SETUP,...scope,broadcasterFundingWei:undefined,guardDefinitions:getOfficialAddress(network,'GuardControllerDefinitions'),rbacDefinitions:getOfficialAddress(network,'RuntimeRBACDefinitions'),uniswapFactory:uniswap.factory,uniswapRouter:uniswap.router,uniswapQuoter:uniswap.quoter,registry:ev.steps.registry.address,executor:ev.steps.executor.address,artifacts:{registry:await abi('PolicyRegistry.sol','PolicyRegistry'),executor:await abi('ConsentExecutor.sol','ConsentExecutor')}});
 }catch(e){return NextResponse.json({error:e instanceof Error?e.message:'Swap configuration unavailable.'},{status:500});}
}
