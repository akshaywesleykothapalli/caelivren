/** AI can choose only among canonical, non-dominated preview candidates. No signing or write tools. */
import type {EvaluatedCandidate} from '../protocol/types';
export const MODEL='@cf/meta/llama-3.3-70b-instruct-fp8-fast';
export const goals=['fewest-authorities','highest-output'] as const;
export type Goal=typeof goals[number];
export function parseAgentRequest(value:unknown):{amount:string;goal:Goal}{
 if(!value||typeof value!=='object'||Array.isArray(value))throw Error('Invalid request');
 const v=value as Record<string,unknown>;
 if(Object.keys(v).sort().join(',')!=='amount,goal'||typeof v.amount!=='string'||!/^0\.\d{1,18}$/.test(v.amount)||!goals.includes(v.goal as Goal))throw Error('Invalid bounded intent');
 return {amount:v.amount,goal:v.goal as Goal};
}
export function modelChoices(candidates:EvaluatedCandidate[]){
 return candidates.filter(c=>c.paretoStatus==='NONDOMINATED'&&!c.hardRejections.length).map(c=>({id:c.id,fee:c.plan.fee,quotedOutputUnits:c.quote.quotedAmountOut.toString(),minimumOutputUnits:c.plan.minAmountOut.toString(),authorityCount:new Set(c.required.map(a=>a.authority.toLowerCase())).size,exceptions:c.required.map(a=>({kind:a.kind,oldValue:a.oldValue.toString(),newValue:a.newValue.toString()}))}));
}
export function validateRecommendation(raw:unknown,choices:ReturnType<typeof modelChoices>,goal:Goal){
 if(typeof raw!=='string'||raw.length>2048)throw Error('Invalid model output');
 const v=JSON.parse(raw.trim().replace(/^```(?:json)?\s*/i,'').replace(/\s*```$/,'')) as Record<string,unknown>;
 if(!v||typeof v!=='object'||Object.keys(v).sort().join(',')!=='id,reason'||typeof v.id!=='string'||typeof v.reason!=='string'||!v.reason.trim()||v.reason.length>400)throw Error('Invalid model output');
 const c=choices.find(x=>x.id===v.id);if(!c)throw Error('Model selected an ineligible plan');
 if(choices.some(x=>goal==='fewest-authorities'?x.authorityCount<c.authorityCount:BigInt(x.quotedOutputUnits)>BigInt(c.quotedOutputUnits)))throw Error('Model selection contradicts the requested objective');
 return {id:c.id,reason:v.reason,fee:c.fee,authorityCount:c.authorityCount};
}
