import { createFixture } from './fixtures';
import { solve } from './solver';
import { hashPlan } from './hashes';
import type { Candidate } from './types';
export type Wire<T> = T extends bigint ? string : T extends readonly (infer U)[] ? Wire<U>[] : T extends object ? {[K in keyof T]:Wire<T[K]>}:T;
export function wire<T>(value:T):Wire<T>{return JSON.parse(JSON.stringify(value,(_,v)=>typeof v==='bigint'?v.toString():v)) as Wire<T>;}
export function fixtureView(){const f=createFixture() as ReturnType<typeof createFixture>&{rawCandidates:Candidate[]};const {rawCandidates,...rest}=f;return wire({...rest,candidates:solve(rawCandidates,f.hard,f.policies).map(c=>({...c,planHash:hashPlan(c.plan,f.chainId,f.executor)}))});}
export type FixtureView=ReturnType<typeof fixtureView>;
