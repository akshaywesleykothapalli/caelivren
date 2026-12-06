/**
 * Supported natural-language intent grammar only. No execution, signers, URLs or implicit defaults.
 * Input is a proposal; callers must show it and require explicit acceptance before preparing anything.
 * Unsupported language fails closed (including scheduling, alternate assets and additional recipients).
 */
export type DraftGoal='fewest-authorities'|'highest-output';
export type LanguageDraft={supplier:string;amount:string;goal:DraftGoal;chainId:11155111;tokenIn:'WETH';tokenOut:'USDC'};
const SUPPLIER='caelivren-supplier.eth';
const MAX=200_000_000_000_000n;
export function parseLanguageIntent(input:string,expectedSupplier=SUPPLIER):LanguageDraft{
 if(typeof input!=='string'||input.length>240||/[\r\n]/.test(input))throw Error('Enter one payment proposal of up to 240 characters.');
 const text=input.trim().toLowerCase().replace(/\s+/g,' ').replace(/[.!]$/,'');
 const m=/^(?:please )?(?:pay|send|spend) (0\.\d{1,18}) weth (?:to|for) ([a-z0-9][a-z0-9.-]*\.eth)(?: (?:in|as) usdc)? (?:with|using|and|prioritizing) (fewest authorities|minimize approvals|minimum approvals|highest output|maximize output)(?: on (?:ethereum )?sepolia)?$/.exec(text);
 if(!m||m[2]!==expectedSupplier)throw Error('Unsupported instruction. Use: Pay 0.00015 WETH to caelivren-supplier.eth in USDC with fewest authorities. Only one Sepolia payment is supported; no scheduling or other assets.');
 const whole=m[1].split('.')[1].padEnd(18,'0');const amountWei=BigInt(whole);
 if(amountWei<=0n||amountWei>MAX)throw Error('Proposed amount is outside the immutable 0.0002 WETH cap.');
 return {supplier:expectedSupplier,amount:m[1],goal:/^(highest|maximize)/.test(m[3])?'highest-output':'fewest-authorities',chainId:11155111,tokenIn:'WETH',tokenOut:'USDC'};
}

export type HandoffDraft={version:1;supplier:LanguageDraft['supplier'];amount:string;goal:DraftGoal;fee:500|3000;block:string};
/** A handoff is untrusted advice, never registered bounds, consent, or executable calldata. */
export function parseHandoff(input:string):HandoffDraft{
 if(input.length>1024)throw Error('Handoff is too large.');
 const v=JSON.parse(input) as Record<string,unknown>;
 if(!v||typeof v!=='object'||Array.isArray(v)||Object.keys(v).sort().join(',')!=='amount,block,fee,goal,supplier,version'||v.version!==1||v.supplier!==SUPPLIER||typeof v.amount!=='string'||(v.goal!=='fewest-authorities'&&v.goal!=='highest-output')||(v.fee!==500&&v.fee!==3000)||typeof v.block!=='string'||!/^\d{1,14}$/.test(v.block))throw Error('Invalid or unsupported handoff.');
 const draft=parseLanguageIntent(`Pay ${v.amount} WETH to ${SUPPLIER} with ${v.goal==='highest-output'?'highest output':'fewest authorities'}`);
 return {version:1,supplier:SUPPLIER,amount:draft.amount,goal:draft.goal,fee:v.fee,block:v.block};
}
