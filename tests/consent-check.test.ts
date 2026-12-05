import {describe,expect,it} from 'vitest';
import type {Address,Hex} from 'viem';
import {checkRequest,planIntegrity,type PlanView} from '../src/client/consent-check';
import {hashPlan} from '../src/protocol/hashes';
import {signingTypes} from '../src/protocol/signing-types';
import type {ConsentDelta,RequiredAtom,SettlementPlan} from '../src/protocol/types';

const EX='0x40c7d1cce7f76d5b168c90fe1b519edaf78c7af6' as Address;
const plan:SettlementPlan={intentId:`0x${'11'.repeat(32)}`,account:'0xd23036Ce512D177D03268aea8d35e1202B98494b',recipient:'0x5988851532b4f80751A94E39C7B48814e7bC25B2',tokenIn:'0xfFf9976782d46CC05630D1f6eBAb18b2324d6B14',tokenOut:'0x1c7D4B196Cb0C7B01d743Fbc6116a902379C7238',amountIn:150000000000000n,minAmountOut:6944144n,fee:3000,sqrtPriceLimitX96:0n,router:'0x3bFA4769FB09eefC5a80d6E87c3B9C650f7Ae48E',pool:'0x6Ce0896eAE6D4BD668fDe41BB784548fb8F59b50',callDataHash:`0x${'22'.repeat(32)}`,policyRoot:`0x${'33'.repeat(32)}`,hardConstraintsHash:`0x${'44'.repeat(32)}`,quoteHash:`0x${'55'.repeat(32)}`,quoteBlock:12276404n,deadline:2000000000n,planNonce:`0x${'66'.repeat(32)}`};
const planHash=hashPlan(plan,11155111,EX) as Hex;
const atom:RequiredAtom={policyId:`0x${'77'.repeat(32)}`,policyVersion:1n,authority:'0x5456b67FB48489665A82Dc6eC18ae7d94F552eD3',kind:1,asset:plan.tokenIn,oldValue:100000000000000n,newValue:150000000000000n};
const v={planHash,plan,executor:EX,chainId:11155111} as unknown as PlanView;
const msg:ConsentDelta={...atom,planHash,nonce:7n,validAfter:1999999000n,validUntil:1999999840n};
const td=(m:Partial<ConsentDelta>={},extra:Record<string,unknown>={})=>({primaryType:'ConsentDelta',types:{ConsentDelta:signingTypes.ConsentDelta},message:{...msg,...m},...extra});

describe('consent page checks before signing',()=>{
 it('accepts the exact request for this plan and exception',()=>{expect(checkRequest(td(),v,atom)).toBeNull();});
 it('plan integrity: contents must hash to the link',()=>{
  expect(planIntegrity(v,planHash)).toBe(true);
  expect(planIntegrity({...v,plan:{...plan,minAmountOut:plan.minAmountOut-1n}},planHash)).toBe(false);
  expect(planIntegrity({...v,chainId:1},planHash)).toBe(false);
  expect(planIntegrity({...v,executor:'0x0000000000000000000000000000000000000001'},planHash)).toBe(false);
 });
 it.each([
  ['another plan',{planHash:`0x${'99'.repeat(32)}` as Hex},'different plan'],
  ['a widened value',{newValue:atom.newValue+1n},'differs from the listed exception'],
  ['another authority',{authority:'0x38Db7522Ab25f11f1529D781602fA5D26fbC38Ed' as Address},'differs'],
  ['another kind',{kind:2},'differs'],
  ['a stale policy version',{policyVersion:2n},'differs'],
  ['a window over 900 s',{validUntil:msg.validAfter+901n},'window'],
  ['an inverted window',{validUntil:msg.validAfter},'window'],
  ['a window past the plan deadline',{validAfter:plan.deadline-100n,validUntil:plan.deadline+1n},'deadline'],
 ] as const)('refuses %s',(_n,m,why)=>{expect(checkRequest(td(m as Partial<ConsentDelta>),v,atom)).toMatch(why);});
 it('refuses altered typed-data structure',()=>{
  expect(checkRequest(td({},{primaryType:'Permit'}),v,atom)).toMatch('primary type');
  expect(checkRequest(td({},{types:{ConsentDelta:signingTypes.ConsentDelta.slice(1)}}),v,atom)).toMatch('fields');
 });
});
