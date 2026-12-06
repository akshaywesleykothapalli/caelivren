/** Intent projection: bounds are recovered from the registration calldata and accepted only if their
 *  EIP-712 hash equals the on-chain IntentRegistered hardHash. Status always comes from executor.status(). */
import {decodeEventLog,decodeFunctionData,getAddress,type Abi,type Address,type Hex} from 'viem';
import {ABIS} from '@bloxchain/sdk';
import {hashHard} from '../protocol/hashes';
import type {HardConstraints} from '../protocol/types';
import {ctx,rpc,CHAIN_ID} from './context';
import {getDb,now} from './db';
import {ApiError} from './errors';
import {fromWire,stringify} from './codec';

export const STATUS=['NONE','ACTIVE','SETTLED','CANCELLED'] as const;
export type IntentView={intentId:Hex;account:Address;hard:HardConstraints;hardHash:Hex;status:typeof STATUS[number]|'EXPIRED';registrationTx:Hex;asOfBlock:bigint};

export {decodeExecutorCall} from './executor-call';
import {decodeExecutorCall} from './executor-call';
import {requireReconciled} from './reconcile';

async function fromChain(intentId:Hex):Promise<{hard:HardConstraints;hardHash:Hex;tx:Hex}>{
 const c=ctx();
 const ev=c.executorAbi.find(x=>x.type==='event'&&x.name==='IntentRegistered')!;
 const logs=await rpc(()=>c.pc.getLogs({address:c.executor,event:ev as never,args:{intentId} as never,fromBlock:c.deployBlock,toBlock:'latest'})) as unknown as {data:Hex;topics:[Hex,...Hex[]];transactionHash:Hex;blockNumber:bigint;blockHash:Hex}[];
 if(!logs.length)throw new ApiError('NOT_FOUND','No IntentRegistered event for this intent.');
 const log=logs[0];if(!log.blockHash||(await rpc(()=>c.pc.getBlock({blockNumber:log.blockNumber}))).hash!==log.blockHash)throw new ApiError('RPC_UNAVAILABLE','Registration log is no longer canonical. Retry.',true);
 const d=decodeEventLog({abi:c.executorAbi,data:log.data,topics:log.topics}) as unknown as {args:{hardHash:Hex}};
 const t=await rpc(()=>c.pc.getTransaction({hash:log.transactionHash!}));
 const call=decodeExecutorCall(t.to,t.input,c.executor,c.executorAbi);
 if(call.functionName!=='registerIntent')throw new ApiError('INVALID_SCHEMA','Registration transaction does not call registerIntent.');
 const hard=fromWire<HardConstraints>(JSON.parse(stringify(call.args![0])));
 const h=hashHard(hard);if(h!==d.args.hardHash)throw new ApiError('PLAN_MISMATCH','Recovered bounds do not hash to the registered hardHash.');
 return {hard,hardHash:h,tx:log.transactionHash!};
}

export async function getIntent(intentId:Hex):Promise<IntentView>{
 if(!/^0x[0-9a-f]{64}$/i.test(intentId))throw new ApiError('INVALID_SCHEMA','intentId must be bytes32 hex.');
 const id=intentId.toLowerCase() as Hex;const c=ctx();await requireReconciled();const db=getDb();
 const row=db.prepare('SELECT * FROM intents WHERE chain_id=? AND executor=? AND intent_id=?').get(String(CHAIN_ID),c.executor.toLowerCase(),id) as Record<string,string>|undefined;
 let hard:HardConstraints,hardHash:Hex,regTx:Hex;
 const canonicalRegistration=db.prepare("SELECT tx_hash,decoded_json FROM chain_events WHERE chain_id=? AND contract_address=? AND canonical=1 AND event_name='IntentRegistered' AND lower(json_extract(decoded_json,'$.intentId'))=?").get(String(CHAIN_ID),c.executor.toLowerCase(),id) as {tx_hash:string;decoded_json:string}|undefined;
 if(row?.registration_tx&&canonicalRegistration?.tx_hash===row.registration_tx){
  hard=fromWire(JSON.parse(row.hard_constraints_json));const event=JSON.parse(canonicalRegistration.decoded_json) as {hardHash:Hex;account:Address};
  if(hashHard(hard)!==event.hardHash||hard.account.toLowerCase()!==event.account.toLowerCase()||row.hard_constraints_hash!==event.hardHash)throw new ApiError('PLAN_MISMATCH','Cached intent bounds differ from their canonical registration event.');
  hardHash=event.hardHash;regTx=canonicalRegistration.tx_hash as Hex;
 }
 else{const r=await fromChain(id);hard=r.hard;hardHash=r.hardHash;regTx=r.tx;}
 const block=await rpc(()=>c.pc.getBlock());
 const s=Number(await rpc(()=>c.pc.readContract({address:c.executor,abi:c.executorAbi,functionName:'status',args:[id],blockNumber:block.number!})));
 if((await rpc(()=>c.pc.getBlock({blockNumber:block.number!}))).hash!==block.hash)throw new ApiError('RPC_UNAVAILABLE','Chain changed during intent projection. Retry.',true);
 if(!STATUS[s]||s===0)throw new ApiError('NOT_FOUND','Intent is absent from the current canonical chain.');
 const status=STATUS[s]==='ACTIVE'&&hard.deadline<block.timestamp?'EXPIRED':STATUS[s];
 db.prepare(`INSERT INTO intents(chain_id,executor,intent_id,account,hard_constraints_hash,hard_constraints_json,status,registration_tx,as_of_block,as_of_block_hash,created_at,updated_at)
  VALUES(?,?,?,?,?,?,?,?,?,?,?,?) ON CONFLICT(chain_id,executor,intent_id) DO UPDATE SET account=excluded.account,hard_constraints_hash=excluded.hard_constraints_hash,hard_constraints_json=excluded.hard_constraints_json,registration_tx=excluded.registration_tx,status=excluded.status,as_of_block=excluded.as_of_block,as_of_block_hash=excluded.as_of_block_hash,updated_at=excluded.updated_at`)
  .run(String(CHAIN_ID),c.executor.toLowerCase(),id,hard.account.toLowerCase(),hardHash,stringify(hard),status==='NONE'?'DRAFT':status,regTx,block.number!.toString(),block.hash!,now(),now());
 return {intentId:id,account:hard.account,hard,hardHash,status,registrationTx:regTx,asOfBlock:block.number!};
}
