import {NextResponse} from 'next/server';
import {readFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {getOfficialAddress} from '@bloxchain/sdk';
import {officialNetwork,uniswap} from '@/src/adapters/bloxchain';
import {inspectTreasuryBase} from '@/src/server/treasury-config';
import {PUBLIC_SETUP} from '@/src/setup/public-config';
export const runtime='nodejs';
export const dynamic='force-dynamic';
// Public configuration and compiled artifacts for the governed setup panel. No secrets.
async function artifact(file:string,name:string){const j=JSON.parse(await readFile(resolve(process.cwd(),`out/${file}/${name}.json`),'utf8'));return {abi:j.abi,bytecode:j.bytecode.object};}
export async function GET(req:Request){
 try{
  const {network}=officialNetwork();
  // Verified deployments from evidence (public addresses), so later steps work in a browser without the local record.
  const ev=JSON.parse(await readFile(resolve(process.cwd(),'evidence/governed-setup.json'),'utf8').catch(()=>'{}'));
  const deployed=ev.steps?.registry?.status==='PASS'&&ev.steps?.executor?.status==='PASS'?{registry:ev.steps.registry.address,executor:ev.steps.executor.address}:null;
  const account=new URL(req.url).searchParams.get("account");const onboarding=account?await inspectTreasuryBase(account):undefined;
  return NextResponse.json({...PUBLIC_SETUP,...(onboarding??{}),deployed,broadcasterFundingWei:PUBLIC_SETUP.broadcasterFundingWei.toString(),chainId:11155111,guardDefinitions:getOfficialAddress(network,'GuardControllerDefinitions'),rbacDefinitions:getOfficialAddress(network,'RuntimeRBACDefinitions'),uniswapFactory:uniswap.factory,uniswapRouter:uniswap.router,artifacts:{registry:await artifact('PolicyRegistry.sol','PolicyRegistry'),executor:await artifact('ConsentExecutor.sol','ConsentExecutor')}});
 }catch(e){return NextResponse.json({error:e instanceof Error?e.message:'Setup configuration unavailable. Run npm run contracts:compile.'},{status:500});}
}
