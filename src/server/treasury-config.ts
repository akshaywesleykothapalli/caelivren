/** Read-only validation of an enrolled, official factory treasury at one pinned block. */
import {getAddress,isAddress,parseAbi,zeroAddress,type Address} from 'viem';
import {ctx,rpc} from './context';
import {ApiError} from './errors';
import {officialNetwork} from '../adapters/bloxchain';
import {readPolicies} from '../swap/live';
import {auditGovernance} from '../public-demo/governance';
import {isProtectedWallet} from '../wallet/testnet';
const abi=parseAbi(['function owner() view returns(address)','function getBroadcasters() view returns(address[])','function getRecovery() view returns(address)']);
export async function inspectTreasury(raw:string){
 if(!isAddress(raw))throw new ApiError('INVALID_SCHEMA','Valid treasury contract address required.');
 const account=getAddress(raw),c=ctx(),block=await rpc(()=>c.pc.getBlock());
 if(await rpc(()=>c.pc.getChainId())!==11155111)throw new ApiError('RPC_UNAVAILABLE','Wrong network.');
 const blockNumber=block.number;const {mint}=officialNetwork();
 if(!await rpc(()=>c.pc.readContract({address:mint.factory,abi:parseAbi(['function isClone(address) view returns(bool)']),functionName:'isClone',args:[account],blockNumber})))throw new ApiError('HARD_CONSTRAINT','Not an official Sepolia Bloxchain clone.');
 if(!await rpc(()=>c.pc.readContract({address:c.registry,abi:parseAbi(['function enrolled(address) view returns(bool)']),functionName:'enrolled',args:[account],blockNumber})))throw new ApiError('HARD_CONSTRAINT','Treasury is not enrolled in this shared policy registry.');
 const [owner,broadcasters,recovery,policy]=await Promise.all([
 rpc(()=>c.pc.readContract({address:account,abi,functionName:'owner',blockNumber})),
 rpc(()=>c.pc.readContract({address:account,abi,functionName:'getBroadcasters',blockNumber})),
 rpc(()=>c.pc.readContract({address:account,abi,functionName:'getRecovery',blockNumber})),
 rpc(()=>readPolicies(c.pc,c.registry,c.registryAbi,account,blockNumber))]);
 if(broadcasters.length!==1)throw new ApiError('HARD_CONSTRAINT','Exactly one broadcaster is supported.');
 const broadcaster=broadcasters[0],signers:[Address,Address,Address]=[policy.policies.treasury.signer,policy.policies.supplier.signer,policy.policies.security.signer];
 const participants=[owner,broadcaster,recovery,...signers];
 if(participants.some(x=>x===zeroAddress||isProtectedWallet(x))||new Set(participants.map(x=>x.toLowerCase())).size!==participants.length)throw new ApiError('HARD_CONSTRAINT','Treasury participants must be distinct test wallets.');
 const audit=await auditGovernance(c.pc,c.executor,c.registry,blockNumber,{account,owner,broadcaster,tokenIn:c.tokenIn});
 if(!audit.pass)throw new ApiError('HARD_CONSTRAINT','Exact settlement permissions or enrollment revocation are missing.');
 if((await rpc(()=>c.pc.getBlock({blockNumber}))).hash!==block.hash)throw new ApiError('RPC_UNAVAILABLE','Pinned block changed.',true);
 return {account,owner,broadcaster,recovery,signers,verifiedBlock:blockNumber.toString()};
}
