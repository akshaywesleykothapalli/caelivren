import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {handle,ok,body,ApiError} from '@/src/server/errors';
export const runtime='nodejs';export const dynamic='force-dynamic';
import {ctx,rpc,CHAIN_ID} from '@/src/server/context';
import {confirmationDepth} from '@/src/server/reconcile';
import {getDb,SCHEMA_VERSION} from '@/src/server/db';
const versionManifestDigest='0x'+createHash('sha256').update(readFileSync('package-lock.json')).update(readFileSync('spec/schema.sql')).digest('hex');
export async function GET(){return handle(async rid=>{const c=ctx();getDb();const [chainId,b]=await rpc(()=>Promise.all([c.pc.getChainId(),c.pc.getBlock()]));if(chainId!==CHAIN_ID)throw new ApiError('GOVERNANCE_UNAVAILABLE','Configured RPC is not Ethereum Sepolia.');const age=Math.floor(Date.now()/1000)-Number(b.timestamp);
 if(age>120)throw new ApiError('RPC_UNAVAILABLE',`Latest block is ${age}s old.`,true);
 const recovery=getDb().prepare('SELECT indexed_through AS indexedThrough,block_hash AS blockHash,updated_at AS updatedAt FROM chain_sync WHERE chain_id=? AND executor=?').get(String(CHAIN_ID),c.executor.toLowerCase())??null;
 return ok({versionManifestDigest,rpcFresh:true,recovery,confirmationPolicy:confirmationDepth()===null?'finalized':{confirmations:confirmationDepth()},status:'ok',chainId:CHAIN_ID,executor:c.executor,registry:c.registry,block:b.number!.toString(),blockAgeSeconds:age,db:SCHEMA_VERSION},200,rid);});}
