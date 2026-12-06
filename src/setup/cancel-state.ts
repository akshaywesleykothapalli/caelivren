/** Read-only cancellation readiness. A receipt or a browser record is never proof of permission. */
import {GuardController,TxAction} from '@bloxchain/sdk';
import {sepolia} from 'viem/chains';
import type {Address,Hex,PublicClient} from 'viem';
import {ROLES} from './governed';
export type CancelState={registered:boolean;executorOnly:boolean;owner:boolean;broadcaster:boolean};
export async function readCancelState(pc:PublicClient,account:Address,owner:Address,executor:Address,selector:Hex):Promise<CancelState>{
 const g=new GuardController(pc,undefined,account,sepolia);
 const [functions,o,b]=await Promise.all([g.getSupportedFunctions(owner),g.getActiveRolePermissions(ROLES.OWNER_ROLE,owner),g.getActiveRolePermissions(ROLES.BROADCASTER_ROLE,owner)]);
 const registered=functions.some(s=>s.toLowerCase()===selector.toLowerCase());
 const targets=registered?await g.getFunctionWhitelistTargets(selector,owner):[];
 const exact=(xs:{functionSelector:string;grantedActionsBitmap:number|bigint}[],action:number)=>xs.some(x=>x.functionSelector.toLowerCase()===selector.toLowerCase()&&BigInt(x.grantedActionsBitmap)===(1n<<BigInt(action)));
 return {registered,executorOnly:targets.length===1&&targets[0].toLowerCase()===executor.toLowerCase(),owner:exact(o,TxAction.SIGN_META_REQUEST_AND_APPROVE),broadcaster:exact(b,TxAction.EXECUTE_META_REQUEST_AND_APPROVE)};
}
export function assertCancelStep(state:CancelState,step:'cancelGuard'|'cancelRole'|'cancel'){
 if(step==='cancelGuard'&&state.registered)throw new Error('cancelIntent is already registered. Do not repeat 7a.');
 if(step!=='cancelGuard'&&(!state.registered||!state.executorOnly))throw new Error('Verify cancelIntent registration and its executor-only whitelist before continuing.');
 if(step==='cancelRole'&&state.owner&&state.broadcaster)throw new Error('Cancellation roles are already enabled. Do not repeat 7b.');
 if(step==='cancel'&&(!state.owner||!state.broadcaster))throw new Error('Cancellation requires OWNER sign-only and BROADCASTER execute-only permissions.');
}
