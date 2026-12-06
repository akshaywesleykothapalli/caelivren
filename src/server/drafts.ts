/** Participant-only registration preparation. An eth_call is not a registered intent. */
import {encodeFunctionData,getAddress,type Hex} from 'viem';
import {ctx,rpc,CHAIN_ID} from './context';
import {getDb,now,tx} from './db';
import {ApiError} from './errors';
import {fromWire,stringify} from './codec';
import {hashHard} from '../protocol/hashes';
import {intentIdFor} from '../swap/live';
import type {HardConstraints} from '../protocol/types';
export async function prepareIntent(input:Record<string,unknown>){
 const c=ctx();let hard:HardConstraints,calldata:Hex;
 try{const wire=input.hardConstraints as Record<string,unknown>;if(!wire||!['absoluteMaxInput','deadline'].every(k=>typeof wire[k]==='string'&&/^\d{1,78}$/.test(wire[k] as string))||!Array.isArray(wire.outputs)||wire.outputs.length<1||wire.outputs.length>2||!wire.outputs.every((o:unknown)=>!!o&&typeof o==='object'&&typeof (o as {minAmount?:unknown}).minAmount==='string'&&/^\d{1,78}$/.test((o as {minAmount:string}).minAmount))||!Array.isArray(wire.fees)||wire.fees.length>2||!Array.isArray(wire.pools)||wire.pools.length>4)throw 0;hard=fromWire<HardConstraints>(wire);hard={...hard,account:getAddress(hard.account),recipient:getAddress(hard.recipient),tokenIn:getAddress(hard.tokenIn)};if(getAddress(String(input.account))!==hard.account)throw 0;calldata=encodeFunctionData({abi:c.executorAbi,functionName:'registerIntent',args:[hard]});}catch{throw new ApiError('INVALID_SCHEMA','account and hardConstraints must encode a valid immutable intent.');}
 const block=await rpc(()=>c.pc.getBlock());
 const nonce=await rpc(()=>c.pc.readContract({address:c.executor,abi:c.executorAbi,functionName:'accountIntentNonce',args:[hard.account],blockNumber:block.number!})) as bigint;
 const id=intentIdFor(CHAIN_ID,c.executor,hard.account,nonce),hardHash=hashHard(hard);
 try{await c.pc.simulateContract({address:c.executor,abi:c.executorAbi,functionName:'registerIntent',args:[hard],account:hard.account,blockNumber:block.number!});}catch(e){const {BaseError,ContractFunctionRevertedError}=await import('viem');if(e instanceof BaseError&&e.walk(x=>x instanceof ContractFunctionRevertedError) instanceof ContractFunctionRevertedError)throw new ApiError('HARD_CONSTRAINT','The executor refused these registration bounds.');throw new ApiError('RPC_UNAVAILABLE','Could not simulate registration. No draft was assumed valid.',true);}
 tx(()=>{const d=getDb(),row=d.prepare('SELECT hard_constraints_hash,status FROM intents WHERE chain_id=? AND executor=? AND intent_id=?').get(String(CHAIN_ID),c.executor.toLowerCase(),id) as {hard_constraints_hash:string;status:string}|undefined;
  if(row&&(row.hard_constraints_hash!==hardHash||row.status!=='DRAFT'))throw new ApiError('PLAN_MISMATCH','This registration nonce already has different bounds or is registered. Refresh chain state.');
  d.prepare("INSERT OR IGNORE INTO intents(chain_id,executor,intent_id,account,hard_constraints_hash,hard_constraints_json,status,as_of_block,as_of_block_hash,created_at,updated_at) VALUES(?,?,?,?,?,?,'DRAFT',?,?,?,?)").run(String(CHAIN_ID),c.executor.toLowerCase(),id,hard.account.toLowerCase(),hardHash,stringify(hard),String(block.number),block.hash!,now(),now());
 });
 return {intentId:id,status:'DRAFT',account:hard.account,target:c.executor,calldata,hardConstraints:hard,hardHash,registrationNonce:nonce,checkedBlock:block.number!,checkedBlockHash:block.hash!,note:'Prepared registration only. Owner signs the governed request and the broadcaster submits it. ACTIVE requires an independently verified IntentRegistered event.'};
}
