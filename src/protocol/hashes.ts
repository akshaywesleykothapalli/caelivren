import { encodeAbiParameters, encodeFunctionData, hashStruct, hashTypedData, keccak256, concatHex, parseAbi, stringToHex, type Address, type Hex } from 'viem';
import { signingTypes } from './signing-types';
import type { ConsentDelta, HardConstraints, PolicySnapshot, QuoteEvidence, SettlementPlan } from './types';
export const swapAbi = parseAbi(['function exactInputSingle((address tokenIn,address tokenOut,uint24 fee,address recipient,uint256 amountIn,uint256 amountOutMinimum,uint160 sqrtPriceLimitX96) params) payable returns (uint256 amountOut)']);
export const domain = (chainId: number, executor: Address) => ({ name: 'ConsentFrontier', version: '1', chainId, verifyingContract: executor } as const);
export const policyId = (account: Address, kind: number): Hex => keccak256(encodeAbiParameters([{type:'address'},{type:'uint8'}],[account,kind]));
export function policyRefs(p: PolicySnapshot) { return [p.treasury,p.supplier,p.security].map((v,i)=>({policyId:policyId(p.account,i+1),version:v.version})); }
export function policyRoot(p: PolicySnapshot): Hex { return keccak256(concatHex(policyRefs(p).map(ref=>hashStruct({data:ref,primaryType:'PolicyRef',types:signingTypes})))); }
export const hashHard = (hard: HardConstraints): Hex => hashStruct({ data: hard, primaryType: 'HardConstraints', types: signingTypes });
export const hashQuote = (quote: QuoteEvidence): Hex => hashStruct({ data: quote, primaryType: 'QuoteEvidence', types: signingTypes });
export const hashPlan = (plan: SettlementPlan, chainId: number, executor: Address): Hex => hashTypedData({ domain: domain(chainId,executor), types: {SettlementPlan:signingTypes.SettlementPlan}, primaryType: 'SettlementPlan', message: plan });
export const hashDelta = (delta: ConsentDelta, chainId: number, executor: Address): Hex => hashTypedData({ domain: domain(chainId,executor), types: {ConsentDelta:signingTypes.ConsentDelta}, primaryType: 'ConsentDelta', message: delta });
export function swapData(p: Pick<SettlementPlan,'tokenIn'|'tokenOut'|'fee'|'recipient'|'amountIn'|'minAmountOut'|'sqrtPriceLimitX96'>): Hex { return encodeFunctionData({abi:swapAbi,functionName:'exactInputSingle',args:[{tokenIn:p.tokenIn,tokenOut:p.tokenOut,fee:p.fee,recipient:p.recipient,amountIn:p.amountIn,amountOutMinimum:p.minAmountOut,sqrtPriceLimitX96:p.sqrtPriceLimitX96}]}); }
export const labelHash = (label: string): Hex => keccak256(stringToHex(label));
