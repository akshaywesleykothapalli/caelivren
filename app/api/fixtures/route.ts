import { NextResponse } from 'next/server';
import { createFixture } from '@/src/protocol/fixtures';
import { solve } from '@/src/protocol/solver';
import { hashPlan } from '@/src/protocol/hashes';
import type { Candidate } from '@/src/protocol/types';
export const dynamic='force-dynamic';
export async function GET(){const f=createFixture() as ReturnType<typeof createFixture>&{rawCandidates:Candidate[]};const candidates=solve(f.rawCandidates,f.hard,f.policies).map(c=>({...c,planHash:hashPlan(c.plan,f.chainId,f.executor)}));return NextResponse.json(JSON.parse(JSON.stringify({...f,rawCandidates:undefined,candidates},(_,v)=>typeof v==='bigint'?v.toString():v)));}
