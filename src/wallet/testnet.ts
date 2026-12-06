import {decodeFunctionData,encodeFunctionData,getAddress,isAddress,keccak256,parseAbi,type Address,type Hex} from 'viem';
export const SEPOLIA_CHAIN_ID=11155111;
export const SEPOLIA_CHAIN_HEX='0xaa36a7';
// Hash of the excluded real-funds address; preserve the block without publishing the address.
const PROTECTED_WALLET_HASH='0xf8fc036869ebca5b6d306f70b5628f4bfc713bc1e5da6500621c76444c1463d8' as Hex;
// Reserved burn address also fails the wallet boundary and is safe to use in tests.
export const PROTECTED_TEST_WALLET='0x000000000000000000000000000000000000dEaD' as Address;
export const BASIC_FACTORY='0xd0B7fb73518a6F02A06213c909EcB9F410C48Da8' as Address;
export type Provider={request:(request:{method:string;params?:unknown[]})=>Promise<unknown>;on?:(event:string,handler:(...args:unknown[])=>void)=>void;removeListener?:(event:string,handler:(...args:unknown[])=>void)=>void};
export function isProtectedWallet(address:string){return isAddress(address,{strict:false})&&(address.toLowerCase()===PROTECTED_TEST_WALLET.toLowerCase()||keccak256(address.toLowerCase() as Hex)===PROTECTED_WALLET_HASH);}
export function assertSeparateTestRoles(owner:string,broadcaster:string,recovery:string){
 const addresses=[owner,broadcaster,recovery];
 if(!addresses.every(a=>isAddress(a)&&!/^0x0{40}$/i.test(a)))throw new Error('Three valid nonzero test wallet addresses are required.');
 if(addresses.some(isProtectedWallet))throw new Error('Your existing real-funds wallet is protected. Use separate test-only addresses for all three roles.');
 if(new Set(addresses.map(a=>a.toLowerCase())).size!==3)throw new Error('Use three distinct owner, broadcaster and recovery addresses.');
}
export function testWalletIssue(address:string,chain:string){
 if(!address)return 'Connect your Caelivren Test account first.';
 if(isProtectedWallet(address))return 'Existing wallet protected — read-only. Select a separate Caelivren Test account.';
 if(chain.toLowerCase()!==SEPOLIA_CHAIN_HEX)return 'Select Ethereum Sepolia (11155111). Transactions are blocked on every other network.';
 return null;
}
const cloneAbi=parseAbi(['function cloneBlox(address initialOwner,address broadcaster,address recovery,uint256 timeLockPeriodSec) returns(address cloneAddress)']);
export type AccountRequest={chainId:number;from:string;to:string;value:string;gas:string;data:Hex};
/** Rechecks account/network after server preparation; never requests network switching or signatures. */
export async function sendTestAccountRequest(provider:Provider,owner:string,broadcaster:string,recovery:string,request:AccountRequest):Promise<Hex>{
 assertSeparateTestRoles(owner,broadcaster,recovery);
 const expectedData=encodeFunctionData({abi:cloneAbi,functionName:'cloneBlox',args:[getAddress(owner),getAddress(broadcaster),getAddress(recovery),86400n]});
 if(request.chainId!==SEPOLIA_CHAIN_ID||!isAddress(request.from)||request.from.toLowerCase()!==owner.toLowerCase()||!isAddress(request.to)||request.to.toLowerCase()!==BASIC_FACTORY.toLowerCase()||request.value!=='0x0'||request.gas!=='0x5f5e100'||request.data.toLowerCase()!==expectedData.toLowerCase())throw new Error('Account request differs from the pinned Sepolia factory, roles, gas bound or zero-value creation call. Nothing submitted.');
 decodeFunctionData({abi:cloneAbi,data:request.data});
 const accounts=await provider.request({method:'eth_accounts'}) as string[];
 const chain=await provider.request({method:'eth_chainId'}) as string;
 const issue=testWalletIssue(accounts[0]||'',chain);if(issue)throw new Error(issue);
 if(accounts[0].toLowerCase()!==owner.toLowerCase())throw new Error('Wallet selection changed. Reconnect the test account before continuing.');
 const balance=await provider.request({method:'eth_getBalance',params:[owner,'latest']}) as string;
 if(BigInt(balance)<=0n)throw new Error('This test account needs free Sepolia test ETH before creation. Do not send real ETH.');
 // Explicit chainId keeps the wallet request tied to Sepolia if the user switches networks mid-flow.
 return await provider.request({method:'eth_sendTransaction',params:[{chainId:SEPOLIA_CHAIN_HEX,from:owner,to:request.to,value:'0x0',gas:request.gas,data:request.data}]}) as Hex;
}
