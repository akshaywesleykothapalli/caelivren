/** Read-only chain recovery worker. No keys, wallet client, signing or public transactions. */
import {setTimeout} from 'node:timers/promises';
import {reconcilePendingOperations} from '../src/server/reconcile';
import {closeDb} from '../src/server/db';
import {stringify} from '../src/server/codec';
import {ApiError} from '../src/server/errors';
const once=process.argv.includes('--once'),stop=new AbortController();
process.on('SIGINT',()=>stop.abort());process.on('SIGTERM',()=>stop.abort());
try{
 do{
  try{console.log(stringify({checkedAt:new Date().toISOString(),mode:'read-only chain recovery',...await reconcilePendingOperations()}));}
  catch(e){console.error(stringify({status:'ERROR',code:e instanceof ApiError?e.code:'INTERNAL',message:e instanceof ApiError?e.message:'Recovery failed. Check local diagnostics.'}));if(once){process.exitCode=1;break;}}
  if(once)break;
  await setTimeout(15000,undefined,{signal:stop.signal}).catch(()=>{});
 }while(!stop.signal.aborted);
}finally{closeDb();}
