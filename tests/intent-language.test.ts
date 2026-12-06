import {describe,it,expect} from 'vitest';
import {parseLanguageIntent} from '../src/protocol/intent-language';
describe('bounded natural-language intent',()=>{
 it('parses supported proposal and explicit objective',()=>{expect(parseLanguageIntent('Please pay 0.00015 WETH to caelivren-supplier.eth in USDC with fewest authorities on Sepolia.')).toEqual({supplier:'caelivren-supplier.eth',amount:'0.00015',goal:'fewest-authorities',chainId:11155111,tokenIn:'WETH',tokenOut:'USDC'});expect(parseLanguageIntent('Spend 0.0002 WETH for caelivren-supplier.eth using highest output').goal).toBe('highest-output');});
 it('rejects unsupported language rather than guessing missing terms',()=>{for(const x of ['pay supplier tomorrow','Pay 0.00015 WETH to other.eth with highest output','Pay 0.00015 WETH to caelivren-supplier.eth with highest output tomorrow','Pay 0.00015 ETH to caelivren-supplier.eth with highest output','Pay 0.00015 WETH to caelivren-supplier.eth in DAI with highest output','Pay 0.00015 WETH to caelivren-supplier.eth with highest output on mainnet','Pay 0.00015 WETH to caelivren-supplier.eth','Pay 0.00015 WETH to caelivren-supplier.eth with highest output and send 1 ETH'])expect(()=>parseLanguageIntent(x)).toThrow();});
 it('rejects zero above cap and malformed amount',()=>{for(const x of ['0.0','0.00021','0.000200000000000001','0.0000000000000000001','1e-4'])expect(()=>parseLanguageIntent(`Pay ${x} WETH to caelivren-supplier.eth with highest output`)).toThrow();});
});

import {parseHandoff} from '../src/protocol/intent-language';
describe('untrusted advisory handoff',()=>{
 const base={version:1,supplier:'caelivren-supplier.eth',amount:'0.00015',goal:'fewest-authorities',fee:3000,block:'12281741'};
 it('accepts only reviewed advisory fields',()=>expect(parseHandoff(JSON.stringify(base))).toEqual(base));
 it('rejects embedded invocation, signatures, altered supplier, fee and cap',()=>{for(const v of [{...base,signature:'0x1'},{...base,calldata:'0x1'},{...base,supplier:'another.eth'},{...base,fee:10000},{...base,amount:'0.00021'}])expect(()=>parseHandoff(JSON.stringify(v))).toThrow();});
});
it('allows an explicitly selected alternative supplier without expanding the public demo allowlist',()=>{
 expect(parseLanguageIntent('Pay 0.00015 WETH to vendor.eth with highest output','vendor.eth').supplier).toBe('vendor.eth');
 expect(()=>parseLanguageIntent('Pay 0.00015 WETH to vendor.eth with highest output','different.eth')).toThrow();
 expect(()=>parseLanguageIntent('Pay 0.00015 WETH to vendor.eth with highest output')).toThrow();
});
