import { keccak256, type Address } from 'viem';
import type { Candidate, Fixture, HardConstraints, PolicySnapshot } from './types';
import { hashHard, hashQuote, labelHash, policyRoot, swapData } from './hashes';
export const addr=(n: number)=>('0x'+n.toString(16).padStart(40,'0')) as Address;
export function createFixture(now=BigInt(Math.floor(Date.now()/1000))): Fixture {
  const hard: HardConstraints={account:addr(101),recipient:addr(102),tokenIn:addr(201),absoluteMaxInput:110000000n,deadline:now+1200n,outputs:[{token:addr(202),minAmount:1000000n},{token:addr(203),minAmount:1000000n}],fees:[500,3000],pools:[addr(301),addr(302),addr(303),addr(304)]};
  const policies: PolicySnapshot={account:hard.account,treasury:{signer:addr(401),version:1n,paused:false,maxInput:100000000n},supplier:{signer:addr(402),version:1n,paused:false,terms:hard.outputs.map((o,i)=>({token:o.token,accepted:i===0,invoiceMinimum:o.minAmount}))},security:{signer:addr(403),version:1n,paused:false,allowedFees:[500]}};
  const rows=[['A','A little more budget',105,202,500,301],['B','A different payment asset',99,203,500,302],['C','A different pool fee',98,202,3000,303],['D','Two precise exceptions',97,203,3000,304],['E','A dominated alternative',106,202,3000,303],['F','Above the hard ceiling',111,202,500,301]] as const;
  const candidates: Candidate[]=rows.map(([id,title,amount,out,fee,pool])=>{
    const quote={pool:addr(pool),amountIn:BigInt(amount)*1000000n,quotedAmountOut:1100000n,blockNumber:1n,blockHash:labelHash('SYNTHETIC BLOCK'),validUntil:now+900n};
    const plan={intentId:labelHash('FIXTURE INTENT '+now),account:hard.account,recipient:hard.recipient,tokenIn:hard.tokenIn,tokenOut:addr(out),amountIn:quote.amountIn,minAmountOut:1000000n,fee,sqrtPriceLimitX96:0n,router:addr(501),pool:addr(pool),callDataHash:labelHash('placeholder'),policyRoot:policyRoot(policies),hardConstraintsHash:hashHard(hard),quoteHash:hashQuote(quote),quoteBlock:quote.blockNumber,deadline:quote.validUntil,planNonce:labelHash('FIXTURE PLAN '+id)};
    plan.callDataHash=keccak256(swapData(plan));return {id,title,quote,plan};
  });
  return {mode:'fixture',chainId:31337,executor:addr(601),hard,policies,candidates:[],createdAt:new Date(Number(now)*1000).toISOString(),...{rawCandidates:candidates}} as Fixture & {rawCandidates:Candidate[]};
}
