/** Independent supplier discovery. No identity or authority is inferred from a name alone. */
import {getAddress,zeroAddress,type Address} from 'viem';
import {normalize} from 'viem/ens';
import {ctx,rpc,CHAIN_ID} from './context';
import {resolveProvider} from '../ens/resolve';
import {fetchManifest} from '../ens/manifest';
import {ApiError} from './errors';
import {policyId} from '../protocol/hashes';
export function validateSupplierName(raw:unknown){
 if(typeof raw!=='string'||raw.length>255||!raw.endsWith('.eth'))throw new ApiError('INVALID_SCHEMA','Enter a normalized .eth name.');
 let normalized:string;try{normalized=normalize(raw);}catch{throw new ApiError('INVALID_SCHEMA','Invalid ENS name.');}
 if(normalized!==raw)throw new ApiError('INVALID_SCHEMA','Use the normalized ENS name: '+normalized);
 return normalized;
}
export async function inspectSupplier(nameRaw:unknown,account?:Address){
 const name=validateSupplierName(nameRaw),c=ctx();const b=await rpc(()=>c.pc.getBlock());
 if((await rpc(()=>c.pc.getChainId()))!==CHAIN_ID)throw new ApiError('RPC_UNAVAILABLE','Wrong network.');
 const address=await rpc(()=>c.pc.getEnsAddress({name,blockNumber:b.number}));
 if(!address||address===zeroAddress)throw new ApiError('NOT_FOUND','ENS address is not registered or does not resolve.');
 const resolved=await resolveProvider(c.pc,name,{addr:getAddress(address),endpointRequired:true},b.number);
 if(resolved.status!=='OK'||!resolved.endpoint||resolved.blockHash!==b.hash)throw new ApiError('HARD_CONSTRAINT','Supplier identity or endpoint could not be verified.');
 const manifest=await fetchManifest(resolved.endpoint,{local:false,expect:{name,supplier:getAddress(address),chainId:CHAIN_ID}});
 if(manifest.status!=='OK'||!manifest.manifest)throw new ApiError('HARD_CONSTRAINT','Supplier manifest refused: '+manifest.status);
 const policy=await rpc(()=>c.pc.readContract({address:c.registry,abi:c.registryAbi,functionName:'getPolicy',args:[policyId(account??c.account,2)],blockNumber:b.number})) as {signer:Address};
 if((await rpc(()=>c.pc.getBlock({blockNumber:b.number}))).hash!==b.hash)throw new ApiError('RPC_UNAVAILABLE','Pinned block changed; retry.',true);
 return {name,address:getAddress(address),block:b.number.toString(),blockHash:b.hash,endpoint:resolved.endpoint,manifest:manifest.manifest,digest:manifest.digest,supplierSignerMatch:address.toLowerCase()===policy.signer.toLowerCase(),note:'Discovery only. Verify counterparty and registered intent; this is not authorization.'};
}
