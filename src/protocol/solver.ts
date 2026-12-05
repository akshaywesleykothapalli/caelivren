import { zeroAddress } from 'viem';
import type { Candidate, EvaluatedCandidate, HardConstraints, PolicySnapshot, RequiredAtom, SettlementPlan } from './types';
import { hashHard, policyId, policyRoot } from './hashes';
const eq = (a: string,b: string)=>a.toLowerCase()===b.toLowerCase();
export function diagnose(plan: SettlementPlan, hard: HardConstraints, policies: PolicySnapshot) {
  const hardRejections: string[] = [];
  if (!eq(plan.account,hard.account)||!eq(plan.account,policies.account)) hardRejections.push('ACCOUNT_MISMATCH');
  if (!eq(plan.recipient,hard.recipient)) hardRejections.push('RECIPIENT_MISMATCH');
  if (!eq(plan.tokenIn,hard.tokenIn)||eq(plan.tokenIn,plan.tokenOut)) hardRejections.push('INPUT_TOKEN_MISMATCH');
  if (plan.amountIn<=0n||plan.amountIn>hard.absoluteMaxInput) hardRejections.push('HARD_SPEND_CAP');
  if (plan.deadline>hard.deadline||plan.deadline<=0n) hardRejections.push('HARD_DEADLINE');
  if (plan.sqrtPriceLimitX96!==0n) hardRejections.push('UNSUPPORTED_PRICE_LIMIT');
  const floor=hard.outputs.find(o=>eq(o.token,plan.tokenOut));
  if (!floor) hardRejections.push('OUTPUT_TOKEN_NOT_PERMITTED');
  else if (plan.minAmountOut<floor.minAmount) hardRejections.push('IMMUTABLE_OUTPUT_FLOOR');
  if (!hard.fees.includes(plan.fee)||!hard.pools.some(p=>eq(p,plan.pool))) hardRejections.push('POOL_NOT_PERMITTED');
  if (!eq(hashHard(hard),plan.hardConstraintsHash)) hardRejections.push('HARD_HASH_MISMATCH');
  if (!eq(policyRoot(policies),plan.policyRoot)) hardRejections.push('POLICY_STALE');
  if ([policies.treasury,policies.supplier,policies.security].some(p=>p.paused)) hardRejections.push('POLICY_PAUSED');
  const term=policies.supplier.terms.find(t=>eq(t.token,plan.tokenOut));
  if (!term||term.invoiceMinimum<=0n) hardRejections.push('SUPPLIER_TERMS_MISSING');
  else if (plan.minAmountOut<term.invoiceMinimum) hardRejections.push('SUPPLIER_OUTPUT_FLOOR');
  const required: RequiredAtom[]=[];
  const atom=(kind: number,asset: RequiredAtom['asset'],oldValue: bigint,newValue: bigint)=> {const policy=[policies.treasury,policies.supplier,policies.security][kind-1];return {policyId:policyId(plan.account,kind),policyVersion:policy.version,authority:policy.signer,kind,asset,oldValue,newValue};};
  if (plan.amountIn>policies.treasury.maxInput) required.push(atom(1,plan.tokenIn,policies.treasury.maxInput,plan.amountIn));
  if (term&&!term.accepted) required.push(atom(2,plan.tokenOut,0n,1n));
  if (!policies.security.allowedFees.includes(plan.fee)) required.push(atom(3,zeroAddress,0n,BigInt(plan.fee)));
  return {hardRejections, required};
}
export function enumerateMinimal(required: RequiredAtom[]): RequiredAtom[][] {
  if (required.length>8) throw new Error('OUT_OF_BOUNDS');
  // Fixed-plan atoms each repair a separate mandatory predicate. Enumerate rather than assume cardinality.
  const masks: number[]=[];
  for(let m=0;m<(1<<required.length);m++) {
    const satisfies=required.every((_,i)=>(m&(1<<i))!==0);
    if (satisfies&&!masks.some(v=>(v&m)===v)) masks.push(m);
  }
  return masks.map(m=>required.filter((_,i)=>(m&(1<<i))!==0));
}
export function solve(candidates: Candidate[], hard: HardConstraints, policies: PolicySnapshot): EvaluatedCandidate[] {
  if(candidates.length>12) throw new Error('OUT_OF_BOUNDS');
  if(candidates.some(c=>!eq(c.plan.tokenIn,hard.tokenIn))) throw new Error('INCOMPARABLE_INPUT_ASSETS');
  const result: EvaluatedCandidate[]=candidates.map(c=>{const d=diagnose(c.plan,hard,policies);return {...c,...d,inclusionMinimalSets:d.hardRejections.length?[]:enumerateMinimal(d.required),paretoStatus:d.hardRejections.length?'INELIGIBLE':'NONDOMINATED'};});
  for(const c of result) if(c.paretoStatus!=='INELIGIBLE') {
    const count=new Set(c.required.map(r=>r.authority.toLowerCase())).size;
    const dominated=result.some(q=>{if(q===c||q.paretoStatus==='INELIGIBLE')return false;const qc=new Set(q.required.map(r=>r.authority.toLowerCase())).size;return qc<=count&&q.plan.amountIn<=c.plan.amountIn&&(qc<count||q.plan.amountIn<c.plan.amountIn);});
    if(dominated)c.paretoStatus='DOMINATED';
  }
  return result;
}
