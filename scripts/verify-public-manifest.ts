/** Read-only public HTTPS ENS cutover check. Never signs or submits transactions. */
import {sepoliaClient} from '../src/adapters/bloxchain';
import {ENS_NAMES,ENDPOINT_KEY} from '../src/ens/config';
import {resolveProvider} from '../src/ens/resolve';
import {fetchManifest} from '../src/ens/manifest';
import {PUBLIC_SETUP} from '../src/setup/public-config';

const [stage,url,...extra]=process.argv.slice(2);
if(!['candidate','published'].includes(stage)||!url||extra.length){
 console.error('Usage: npm run verify:manifest -- candidate|published <public-https-url>');
 process.exitCode=1;
}else{
 try{
  const supplier=ENS_NAMES[1],c=sepoliaClient();
  const chainId=await c.getChainId();if(chainId!==11155111)throw new Error('Expected Ethereum Sepolia.');
  const block=await c.getBlock({blockTag:'finalized'});
  const ens=await resolveProvider(c as never,supplier.name,{addr:supplier.addr,endpointRequired:true},block.number);
  if(ens.status!=='OK'||!ens.resolver||ens.blockHash!==block.hash)throw new Error('Supplier ENS identity could not be verified at the finalized block.');
  const manifest=await fetchManifest(url,{local:false,expect:{name:supplier.name,supplier:supplier.addr,chainId}});
  const correctTerms=manifest.status==='OK'&&manifest.manifest?.acceptedOutputTokens.length===1&&manifest.manifest.acceptedOutputTokens[0].toLowerCase()===PUBLIC_SETUP.tokenOut.toLowerCase()&&manifest.manifest.acceptedFeeTiers?.length===2&&[500,3000].every(f=>manifest.manifest!.acceptedFeeTiers!.includes(f));
  const endpointMatches=ens.endpoint===url;
  const passed=!!correctTerms&&(stage==='candidate'||endpointMatches);
  console.log(JSON.stringify({status:passed?'PASS':'FAIL',stage,chainId,block:block.number.toString(),blockHash:block.hash,ensName:supplier.name,resolver:ens.resolver,supplier:ens.addr,key:ENDPOINT_KEY,currentEndpoint:ens.endpoint,candidate:url,endpointMatches,manifestStatus:manifest.status,manifestDigest:manifest.digest??null,correctTerms},null,2));
  if(!passed)process.exitCode=1;
 }catch(error){console.error(error instanceof Error?error.message:'Manifest verification failed.');process.exitCode=1;}
}
