/** Pure checks the consent page runs in the authority's browser before asking its wallet to sign (FR-07). */
import type {Address,Hex} from 'viem';
import {hashPlan} from '../protocol/hashes';
import {signingTypes} from '../protocol/signing-types';
import type {ConsentDelta,HardConstraints,QuoteEvidence,RequiredAtom,SettlementPlan} from '../protocol/types';

export type PlanView={planHash:Hex;status:string;intent:{intentId:Hex;status:string;hard:HardConstraints;hardHash:Hex;registrationTx:Hex};plan:SettlementPlan;quote:QuoteEvidence;title:string;paretoStatus:string;hardRejections:string[];requirements:{index:number;atom:RequiredAtom;consent:string|null;consentStatus:string|null}[];sourceBlock:bigint;executor:Address;chainId:number};
const lc=(a:string)=>a.toLowerCase();
const sameAtom=(d:ConsentDelta,a:RequiredAtom)=>lc(d.policyId)===lc(a.policyId)&&d.policyVersion===a.policyVersion&&lc(d.authority)===lc(a.authority)&&Number(d.kind)===a.kind&&lc(d.asset)===lc(a.asset)&&d.oldValue===a.oldValue&&d.newValue===a.newValue;

/** Local checks on a server-supplied consent request. Returns a reason, or null if it is safe to show for signing. */
export function checkRequest(td:{primaryType?:string;types?:Record<string,unknown>;message:ConsentDelta},v:PlanView,atom:RequiredAtom):string|null{
 if(td.primaryType!=='ConsentDelta')return 'wrong primary type';
 if(JSON.stringify(td.types?.ConsentDelta)!==JSON.stringify(signingTypes.ConsentDelta))return 'typed-data fields differ from CF-1 ConsentDelta';
 const m=td.message;
 if(lc(m.planHash)!==lc(v.planHash))return 'request is bound to a different plan';
 if(!sameAtom(m,atom))return 'request differs from the listed exception';
 if(m.validUntil<=m.validAfter||m.validUntil-m.validAfter>900n)return 'consent window is invalid';
 if(m.validUntil>v.plan.deadline)return 'consent outlives the plan deadline';
 return null;
}


/** The plan the server returned must hash to the plan hash in the link (chain 11155111, the plan's executor). */
export const planIntegrity=(v:Pick<PlanView,'plan'|'executor'|'chainId'>,planHash:string)=>v.chainId===11155111&&hashPlan(v.plan,11155111,v.executor)===lc(planHash);
