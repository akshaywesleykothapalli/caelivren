import {describe,it,expect} from 'vitest';
import {encodeFunctionData,parseAbi,type Hex} from 'viem';
import {assertSeparateTestRoles,testWalletIssue,sendTestAccountRequest,PROTECTED_TEST_WALLET,BASIC_FACTORY,type Provider} from '../src/wallet/testnet';
const owner='0x0000000000000000000000000000000000000011',broadcaster='0x0000000000000000000000000000000000000012',recovery='0x0000000000000000000000000000000000000013';
const abi=parseAbi(['function cloneBlox(address,address,address,uint256) returns(address)']);
const request=()=>({chainId:11155111,from:owner,to:BASIC_FACTORY,value:'0x0',gas:'0x5f5e100',data:encodeFunctionData({abi,functionName:'cloneBlox',args:[owner,broadcaster,recovery,86400n]})});
function wallet(address=owner,chain='0xaa36a7',balance='0x10000000000000000'){const calls:string[]=[];const provider:Provider={async request({method,params}){calls.push(method);if(method==='eth_accounts')return [address];if(method==='eth_chainId')return chain;if(method==='eth_getBalance')return balance;if(method==='eth_sendTransaction'){expect((params![0] as {chainId:string}).chainId).toBe('0xaa36a7');return '0x'+'01'.repeat(32);}throw new Error(method);}};return {provider,calls};}
describe('test-only wallet boundary',()=>{
 it('protects the reserved denied wallet in every role, case-insensitively',()=>{for(let i=0;i<3;i++){const roles=[owner,broadcaster,recovery];roles[i]=PROTECTED_TEST_WALLET.toLowerCase();expect(()=>assertSeparateTestRoles(...roles as [string,string,string])).toThrow('protected');}expect(testWalletIssue(PROTECTED_TEST_WALLET,'0xaa36a7')).toContain('read-only');});
 it('rejects duplicate and zero roles before any wallet request',()=>{expect(()=>assertSeparateTestRoles(owner,owner,recovery)).toThrow('distinct');expect(()=>assertSeparateTestRoles(owner,broadcaster,'0x'+'0'.repeat(40))).toThrow('nonzero');});
 it.each(['0x1','0x2105','0x14a34','0x7a69'])('never sends a transaction on chain %s',async chain=>{const w=wallet(owner,chain);await expect(sendTestAccountRequest(w.provider,owner,broadcaster,recovery,request())).rejects.toThrow('Sepolia');expect(w.calls).not.toContain('eth_sendTransaction');});
 it('rejects a wallet switched after request preparation',async()=>{const w=wallet(PROTECTED_TEST_WALLET);await expect(sendTestAccountRequest(w.provider,owner,broadcaster,recovery,request())).rejects.toThrow('read-only');expect(w.calls).not.toContain('eth_sendTransaction');});
 it('rejects another test account selected after preparation',async()=>{const w=wallet(recovery);await expect(sendTestAccountRequest(w.provider,owner,broadcaster,recovery,request())).rejects.toThrow('selection changed');expect(w.calls).not.toContain('eth_sendTransaction');});
 it('blocks altered destination, chain, value, gas, owner and calldata',async()=>{for(const patch of [{to:owner},{chainId:1},{value:'0x1'},{gas:'0x1'},{from:recovery},{data:'0x' as Hex}]){const w=wallet();await expect(sendTestAccountRequest(w.provider,owner,broadcaster,recovery,{...request(),...patch})).rejects.toThrow('pinned Sepolia');expect(w.calls).toEqual([]);}});
 it('blocks an unfunded test account without requesting a transaction',async()=>{const w=wallet(owner,'0xaa36a7','0x0');await expect(sendTestAccountRequest(w.provider,owner,broadcaster,recovery,request())).rejects.toThrow('free Sepolia');expect(w.calls).not.toContain('eth_sendTransaction');});
 it('prepares exactly one zero-value Sepolia wallet request for a valid separate account',async()=>{const w=wallet();await sendTestAccountRequest(w.provider,owner,broadcaster,recovery,request());expect(w.calls.filter(c=>c==='eth_sendTransaction')).toHaveLength(1);expect(w.calls).not.toContain('eth_signTypedData_v4');});
});

describe('explicit connected role selection',()=>{
 it('accepts the second explicitly connected role without relying on the first account',async()=>{
  const {requireTestWalletRole}=await import('../src/wallet/testnet');const calls:string[]=[];
  const p:Provider={request:async({method})=>{calls.push(method);return method==='eth_chainId'?'0xaa36a7':[owner,broadcaster];}};
  expect((await requireTestWalletRole(p,broadcaster)).toLowerCase()).toBe(broadcaster.toLowerCase());expect(calls).toEqual(['eth_chainId','eth_accounts']);
 });
 it('fails closed for unconnected and protected roles and wrong chain',async()=>{
  const {requireTestWalletRole}=await import('../src/wallet/testnet');await expect(requireTestWalletRole(wallet(owner).provider,broadcaster)).rejects.toThrow('exact required test role');
  await expect(requireTestWalletRole(wallet(owner).provider,PROTECTED_TEST_WALLET)).rejects.toThrow('protected');
  await expect(requireTestWalletRole(wallet(owner,'0x1').provider,owner)).rejects.toThrow('Sepolia');
 });
 it('asks permission only via the explicit connect helper, excludes protected accounts',async()=>{
  const {connectPaymentRoles}=await import('../src/wallet/testnet');const calls:string[]=[];
  const p:Provider={request:async({method})=>{calls.push(method);return method==='eth_chainId'?'0xaa36a7':method==='eth_accounts'?[owner,broadcaster,PROTECTED_TEST_WALLET]:[];}};
  expect((await connectPaymentRoles(p,owner,broadcaster)).map(x=>x.toLowerCase())).toEqual([owner,broadcaster]);expect(calls).toEqual(['eth_chainId','wallet_requestPermissions','eth_accounts']);
 });
});
