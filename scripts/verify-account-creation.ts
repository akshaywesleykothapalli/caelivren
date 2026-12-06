// Read-only verification of the public Sepolia governed-account creation transaction.
// Usage: npx tsx scripts/verify-account-creation.ts <txHash>
import {writeFile} from 'node:fs/promises';
import {encodeFunctionData,formatEther,getAddress,parseAbi,type Hex} from 'viem';
import {sepolia} from 'viem/chains';
import {BasicFactory,assertOwnedAccount} from '@bloxchain/sdk';
import {officialNetwork,sepoliaClient,accountRuntimeMatches} from '../src/adapters/bloxchain';
const hash=process.argv[2] as Hex;if(!/^0x[0-9a-fA-F]{64}$/.test(hash??''))throw new Error('Pass a transaction hash.');
const expected={owner:'0x6A1eF9a9BEd3416FcECB75e0F7E6C210B2Ab493f',broadcaster:'0x6E99Df9334aeA3988403Ee53abB2327741652dE6',recovery:'0x1Aa33f84062d115c710bF9423fe82EbC43328752',timelock:86400n} as const;
const c=sepoliaClient();const {mint,gas}=officialNetwork();
const [tx,rc,chainId]=await Promise.all([c.getTransaction({hash}),c.getTransactionReceipt({hash}),c.getChainId()]);
const report0:Record<string,unknown>={};const checks:{name:string;status:'PASS'|'FAIL'|'INFO';detail:unknown}[]=[];
const check=(name:string,ok:boolean,detail:unknown)=>checks.push({name,status:ok?'PASS':'FAIL',detail});
check('Chain is Ethereum Sepolia',chainId===11155111&&tx.chainId===11155111,{rpc:chainId,tx:tx.chainId});
check('Sender is Caelivren Test owner',tx.from.toLowerCase()===expected.owner.toLowerCase(),tx.from);
const cloneAbi=parseAbi(['function cloneBlox(address,address,address,uint256) returns(address)']);
const expectedCall=encodeFunctionData({abi:cloneAbi,functionName:'cloneBlox',args:[expected.owner,expected.broadcaster,expected.recovery,expected.timelock]});
const direct=tx.to?.toLowerCase()===mint.factory.toLowerCase();
report0.shape=direct?'direct factory call':{type:tx.type,to:tx.to,selector:tx.input.slice(0,10),authorizationList:(tx as any).authorizationList?.map((a:any)=>({address:a.address,chainId:a.chainId,nonce:a.nonce}))};
check('Zero value',tx.value===0n,tx.value.toString());
check(direct?'Direct call to official BasicFactory':'Wallet wrapper contains exact cloneBlox call to official BasicFactory',direct?tx.input.toLowerCase()===expectedCall.toLowerCase():tx.input.toLowerCase().includes(mint.factory.slice(2).toLowerCase())&&tx.input.toLowerCase().includes(expectedCall.slice(2).toLowerCase()),{to:tx.to,expectedCall:expectedCall.slice(0,10)});
const created=rc.logs.find(l=>l.address.toLowerCase()===mint.factory.toLowerCase());
check('Factory event: implementation, owner',!!created&&created.topics[1]?.slice(26).toLowerCase()===mint.implementation.slice(2).toLowerCase()&&created.topics[3]?.slice(26).toLowerCase()===expected.owner.slice(2).toLowerCase(),created?.topics);
check('Receipt status success',rc.status==='success',{status:rc.status,blockNumber:rc.blockNumber.toString(),gasUsed:rc.gasUsed.toString(),gasLimit:tx.gas.toString(),effectiveGasPrice:rc.effectiveGasPrice.toString(),feeEth:formatEther(rc.gasUsed*rc.effectiveGasPrice)});
const factory=new BasicFactory(c,undefined,mint.factory,sepolia,gas);const account=factory.cloneAddressFromReceipt(rc);
check('Clone address decoded from receipt',!!account,account);
const report:Record<string,unknown>={checkedAt:new Date().toISOString(),chainId,transactionHash:hash,blockNumber:rc.blockNumber.toString(),factory:mint.factory,account,explorer:`https://sepolia.etherscan.io/tx/${hash}`,...report0,checks};
if(account){
 const code=await c.getCode({address:account});check('Account has code',!!code&&code!=='0x',code?`${(code.length-2)/2} bytes`:'none');
 try{await assertOwnedAccount(c,account,getAddress(expected.owner));check('SDK assertOwnedAccount(owner)',true,expected.owner);}catch(e:any){check('SDK assertOwnedAccount(owner)',false,String(e.shortMessage??e.message).slice(0,200));}
 const abi=parseAbi(['function owner() view returns(address)','function getBroadcasters() view returns(address[])','function getRecovery() view returns(address)','function getTimeLockPeriodSec() view returns(uint256)']);
 const read=async(fn:'owner'|'getBroadcasters'|'getRecovery'|'getTimeLockPeriodSec')=>c.readContract({address:account,abi,functionName:fn} as any) as Promise<any>;
 const [o,b,r,t]=await Promise.all([read('owner'),read('getBroadcasters'),read('getRecovery'),read('getTimeLockPeriodSec')]);
 check('owner() equals Caelivren Test',String(o).toLowerCase()===expected.owner.toLowerCase(),o);
 check('getBroadcasters() equals [broadcaster]',Array.isArray(b)&&b.length===1&&b[0].toLowerCase()===expected.broadcaster.toLowerCase(),b);
 check('getRecovery() equals recovery',String(r).toLowerCase()===expected.recovery.toLowerCase(),r);
 check('getTimeLockPeriodSec() equals 86400',t===expected.timelock,String(t));
}
const [nonce,bal,ownerCode]=await Promise.all([c.getTransactionCount({address:expected.owner}),c.getBalance({address:expected.owner}),c.getCode({address:expected.owner})]);
checks.push({name:'Owner after creation',status:'INFO',detail:{nonce,testEth:formatEther(bal),code:ownerCode??'0x',eip7702Delegate:ownerCode?.startsWith('0xef0100')?'0x'+ownerCode.slice(8):null}});
report.status=checks.every(x=>x.status!=='FAIL')?'PASS':'FAIL';
report.scope='Public Sepolia reads of a user-signed transaction. Creation alone does not configure settlement permissions or pass the Bloxchain sponsor gate.';
await writeFile(process.argv[3]??'evidence/account-creation.json',JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify(report,null,2));
