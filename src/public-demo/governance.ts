/** Read-only, block-pinned Bloxchain role and target audit. Minimal ABI mirrors SDK GuardController. */
import {keccak256,parseAbi,toHex,type Address,type Hex,type PublicClient} from 'viem';
import {PUBLIC_SETUP as S} from '../setup/public-config';
const abi=parseAbi([
 'function getActiveRolePermissions(bytes32 roleHash) view returns ((bytes4 functionSelector,uint16 grantedActionsBitmap,bytes4[] handlerForSelectors)[])',
 'function getFunctionWhitelistTargets(bytes4 functionSelector) view returns (address[])',
 'function hasRole(bytes32 roleHash,address wallet) view returns (bool)',
]);
export const OWNER_ROLE=keccak256(toHex('OWNER_ROLE')),BROADCASTER_ROLE=keccak256(toHex('BROADCASTER_ROLE'));
export const SIGN_ONLY=1<<3,EXECUTE_ONLY=1<<6;
export function classifyPermission(owner:number[],broadcaster:number[],targets:readonly Address[],target:Address,revoked:boolean){
 const exactTarget=targets.length===1&&targets[0].toLowerCase()===target.toLowerCase();
 const roleMatch=revoked?owner.length===0&&broadcaster.length===0:owner.length===1&&owner[0]===SIGN_ONLY&&broadcaster.length===1&&broadcaster[0]===EXECUTE_ONLY;
 return {exactTarget,roleMatch,pass:exactTarget&&roleMatch};
}
export async function auditGovernance(pc:PublicClient,executor:Address,registry:Address,blockNumber:bigint,scope:{account:Address;owner:Address;broadcaster:Address;tokenIn:Address}=S){
 const read={address:scope.account,account:scope.owner,abi,blockNumber} as const;
 const [owner,broadcaster,ownerRole,broadcasterRole]=await Promise.all([
 pc.readContract({...read,functionName:'getActiveRolePermissions',args:[OWNER_ROLE]}),pc.readContract({...read,functionName:'getActiveRolePermissions',args:[BROADCASTER_ROLE]}),
 pc.readContract({...read,functionName:'hasRole',args:[OWNER_ROLE,scope.owner]}),pc.readContract({...read,functionName:'hasRole',args:[BROADCASTER_ROLE,scope.broadcaster]})]);
 const defs=[['Enroll policy','0xc15596b7',registry,true],['Register intent','0xd34058f8',executor,false],['Approve WETH','0x095ea7b3',scope.tokenIn,false],['Settle intent','0xab91cc5a',executor,false],['Cancel intent','0xd55f960d',executor,false]] as const;
 const rows=await Promise.all(defs.map(async ([label,selector,target,revoked])=>{
  const targets=await pc.readContract({...read,functionName:'getFunctionWhitelistTargets',args:[selector as Hex]});
  const bitmap=(p:typeof owner)=>p.filter(x=>x.functionSelector.toLowerCase()===selector).map(x=>Number(x.grantedActionsBitmap));
  const o=bitmap(owner),b=bitmap(broadcaster);
  return {label,selector,target,revoked,owner:o,broadcaster:b,targets,...classifyPermission(o,b,targets,target,revoked)};
 }));
 return {account:scope.account,owner:scope.owner,broadcaster:scope.broadcaster,ownerRole,broadcasterRole,rows,pass:ownerRole&&broadcasterRole&&rows.every(r=>r.pass)};
}
