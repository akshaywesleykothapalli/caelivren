/** Hosted Sepolia startup gate. No signing, transaction submission or secrets in output. */
import {isAbsolute} from 'node:path';
import {statSync} from 'node:fs';
import {ctx,CHAIN_ID} from '../src/server/context';
import {getDb,closeDb,SCHEMA_VERSION} from '../src/server/db';

function configuration(){
 const origin=new URL(process.env.CAELIVREN_ORIGIN??'');
 if(origin.protocol!=='https:'||origin.username||origin.password||origin.pathname!=='/'||origin.search||origin.hash||['localhost','127.0.0.1','[::1]'].includes(origin.hostname))throw new Error('Set CAELIVREN_ORIGIN to the hosted HTTPS origin.');
 if(process.env.CAELIVREN_LOCAL_ENDPOINTS!=='0')throw new Error('Set CAELIVREN_LOCAL_ENDPOINTS=0.');
 if(process.env.CAELIVREN_EVIDENCE_MODE!=='live'||process.env.CAELIVREN_CONFIRMATIONS)throw new Error('Use live evidence and finalized chain indexing.');
 const file=process.env.CAELIVREN_DB;
 if(!file||!isAbsolute(file)||file===':memory:')throw new Error('Set CAELIVREN_DB to an absolute path on persistent storage.');
 if(!statSync(file).isFile())throw new Error('Initialize or restore the persistent SQLite database before release.');
 if(!process.env.SEPOLIA_RPC_URL)throw new Error('Configure SEPOLIA_RPC_URL.');
}

try{
 configuration();
 const db=getDb();
 const check=db.prepare('PRAGMA quick_check').get();
 if(check?.quick_check!=='ok'||db.prepare('PRAGMA foreign_key_check').get())throw new Error('Database integrity check failed.');
 const {pc,account,executor,registry}=ctx();
 const [chainId,block,finalized]=await Promise.all([pc.getChainId(),pc.getBlock(),pc.getBlock({blockTag:'finalized'})]);
 if(chainId!==CHAIN_ID||Number(block.timestamp)<Math.floor(Date.now()/1000)-120||!finalized.hash)throw new Error('RPC must provide fresh Sepolia head and finalized blocks.');
 for(const address of [account,executor,registry]){
  const code=await pc.getCode({address,blockNumber:finalized.number});
  if(!code||code==='0x')throw new Error('Configured account or contract has no finalized bytecode.');
 }
 console.log(JSON.stringify({status:'PASS',chainId,schema:SCHEMA_VERSION,finalizedBlock:finalized.number.toString(),databaseIntegrity:'ok'}));
}catch(error){
 // RPC failures may include operator credentials; only report a generic chain or configuration failure.
 console.error('Release preflight failed. Check HTTPS origin, production flags, persistent database, and fresh Sepolia RPC with deployed contract code.');
 process.exitCode=1;
}finally{closeDb();}
