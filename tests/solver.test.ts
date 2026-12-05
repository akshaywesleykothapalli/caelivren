import { describe,it,expect } from 'vitest';
import { createFixture } from '../src/protocol/fixtures';
import { solve } from '../src/protocol/solver';
import { hashPlan, hashHard, policyRoot } from '../src/protocol/hashes';
import type { Candidate } from '../src/protocol/types';
const fixture=()=>createFixture(1900000000n) as ReturnType<typeof createFixture>&{rawCandidates:Candidate[]};
describe('bounded consent resolution',()=>{
 it('finds fixed-plan minimal sets and the two-dimensional Pareto frontier',()=>{const f=fixture();const r=solve(f.rawCandidates,f.hard,f.policies);expect(r.map(c=>c.required.map(a=>a.kind))).toEqual([[1],[2],[3],[2,3],[1,3],[1]]);expect(r.filter(c=>c.paretoStatus==='NONDOMINATED').map(c=>c.id)).toEqual(['C','D']);expect(r.at(-1)?.hardRejections).toContain('HARD_SPEND_CAP');});
 it('fails closed when any hard field changes',()=>{const f=fixture();const p={...f.rawCandidates[0].plan,recipient:f.hard.account};expect(solve([{...f.rawCandidates[0],plan:p}],f.hard,f.policies)[0].hardRejections).toContain('RECIPIENT_MISMATCH');});
 it('invalidates the root when an otherwise satisfied policy version changes',()=>{const f=fixture();const before=policyRoot(f.policies);f.policies.supplier.version++;expect(policyRoot(f.policies)).not.toBe(before);expect(solve(f.rawCandidates,f.hard,f.policies)[0].hardRejections).toContain('POLICY_STALE');});
 it('binds every plan to the domain, economics and hard constraints',()=>{const f=fixture();const p=f.rawCandidates[0].plan;const h=hashPlan(p,31337,f.executor);expect(hashPlan({...p,amountIn:p.amountIn+1n},31337,f.executor)).not.toBe(h);expect(hashPlan(p,11155111,f.executor)).not.toBe(h);expect(hashHard({...f.hard,absoluteMaxInput:111n})).not.toBe(p.hardConstraintsHash);});
 it('retains ties and rejects oversized or incomparable requests',()=>{const f=fixture();const c=f.rawCandidates[2];const r=solve([c,{...c,id:'tie'}],f.hard,f.policies);expect(r.every(p=>p.paretoStatus==='NONDOMINATED')).toBe(true);expect(()=>solve(Array(13).fill(c),f.hard,f.policies)).toThrow('OUT_OF_BOUNDS');});
});
