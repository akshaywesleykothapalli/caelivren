/** P4 read-only refusal matrix against the deployed Sepolia ConsentExecutor. Sends nothing.
 *  Recovers the exact settle arguments from the public governed settle transaction, then eth_calls the executor
 *  one block before settlement (archive state) with mutated arguments, and at the latest block for replay.
 *  These are real contract evaluations at the enforcement boundary, but they are eth_call results, not mined txs.
 *  Usage: npx tsx scripts/check-live-refusals.ts → evidence/P4-live-refusals.json */
import {readFile,writeFile} from 'node:fs/promises';
import {decodeFunctionData,keccak256,type Abi,type Address,type Hex} from 'viem';
import {sepoliaClient} from '../src/adapters/bloxchain';
import {PUBLIC_SETUP as S} from '../src/setup/public-config';
import {simulateSettle} from '../src/swap/live';
import {swapData} from '../src/protocol/hashes';
import type {SettlementPlan} from '../src/protocol/types';

const SETTLE_TX='0xa7010ef91535393fbdf137b16a613c2d578e735988b820ae5dc3f4ce7ae79141' as Hex;
const c=sepoliaClient();
const ev=JSON.parse(await readFile('evidence/governed-setup.json','utf8'));const executor=ev.steps.executor.address as Address;
const exAbi=JSON.parse(await readFile('out/ConsentExecutor.sol/ConsentExecutor.json','utf8')).abi as Abi;
const gAbi=JSON.parse(await readFile('node_modules/@bloxchain/contracts/abi/GuardController.abi.json','utf8')) as Abi;
const [tx,rc]=await Promise.all([c.getTransaction({hash:SETTLE_TX}),c.getTransactionReceipt({hash:SETTLE_TX})]);
const outer=decodeFunctionData({abi:gAbi,data:tx.input}) as unknown as {args:[{txRecord:{params:{executionSelector:Hex;executionParams:Hex}}}]};
const prm=outer.args[0].txRecord.params;
const inner=decodeFunctionData({abi:exAbi,data:(prm.executionSelector+prm.executionParams.slice(2)) as Hex});
if(inner.functionName!=='settle')throw new Error('settle tx does not carry settle');
const [plan,refs,quote,deltas]=inner.args as unknown as [SettlementPlan,unknown,unknown,{delta:Record<string,unknown>;signature:Hex}[]];
const before=rc.blockNumber-1n;const acct=S.account as Address;
const at=(blockNumber:bigint)=>({...c,simulateContract:(a:Parameters<typeof c.simulateContract>[0])=>c.simulateContract({...a,blockNumber} as never)}) as typeof c;
const sim=(from:Address,args:unknown[],block:bigint)=>simulateSettle(at(block) as never,executor,exAbi,from,args);
const reh=(p:SettlementPlan)=>({...p,callDataHash:keccak256(swapData(p))});
const flip=(sig:Hex)=>(sig.slice(0,10)+(sig[10]==='0'?'1':'0')+sig.slice(11)) as Hex;
type Row={name:string;layer:string;block:string;caller:string;expected:string;actual:string;ok:boolean};
const rows:Row[]=[];
const run=async(name:string,expected:string,from:Address,args:unknown[],block:bigint)=>{const actual=await sim(from,args,block);rows.push({name,layer:'ConsentExecutor.settle (eth_call, Sepolia)',block:block.toString(),caller:from,expected,actual,ok:actual===expected});console.log(actual===expected?'✓':'✗',name,actual);};
const exact=[plan,refs,quote,deltas];
await run('Control: exact approved args as the governed account, one block before settlement','OK',acct,exact,before);
await run('No consent supplied','MissingDelta',acct,[plan,refs,quote,[]],before);
await run('Modified plan (minAmountOut-1) reusing the approved consent','InvalidDelta',acct,[reh({...plan,minAmountOut:plan.minAmountOut-1n}),refs,quote,deltas],before);
await run('Widened consent value (newValue+1) with the original signature','InvalidDelta',acct,[plan,refs,quote,[{...deltas[0],delta:{...deltas[0].delta,newValue:(deltas[0].delta.newValue as bigint)+1n}}]],before);
await run('Tampered consent signature','InvalidSignature',acct,[plan,refs,quote,[{...deltas[0],signature:flip(deltas[0].signature)}]],before);
await run('Unauthorized recipient (owner address) with the approved consent','HardConstraint',acct,[reh({...plan,recipient:S.owner as Address}),refs,quote,deltas],before);
await run('Unauthorized caller: broadcaster EOA calls settle directly','WrongAccount',S.broadcaster as Address,exact,before);
await run('Unauthorized caller: owner EOA calls settle directly','WrongAccount',S.owner as Address,exact,before);
await run('Unauthorized caller: Treasury signer calls settle directly','WrongAccount',S.signers[0] as Address,exact,before);
const latest=await c.getBlockNumber();
await run('Replay of the exact settled args at the latest block','IntentInactive',acct,exact,latest);
const status=rows.every(r=>r.ok)?'PASS':'FAIL';
const out={chainId:11155111,mode:'read-only eth_call against the deployed executor; no transaction sent',executor,settleTx:SETTLE_TX,settleBlock:rc.blockNumber.toString(),preSettleBlock:before.toString(),latestBlock:latest.toString(),planHash:(deltas[0].delta.planHash as Hex),rows,status,checkedAt:new Date().toISOString()};
await writeFile(process.argv[2]??'evidence/P4-live-refusals.json',JSON.stringify(out,(_k,v)=>typeof v==='bigint'?v.toString():v,2)+'\n');console.log(status);process.exit(status==='PASS'?0:1);
