/** Consistent SQLite snapshots and non-destructive restore to a fresh database file. */
import {DatabaseSync} from 'node:sqlite';
import {chmodSync,linkSync,mkdtempSync,rmSync,statSync} from 'node:fs';
import {dirname,join,resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {SCHEMA_VERSION} from '../src/server/db';

function verify(db:DatabaseSync){
 const checks=db.prepare('PRAGMA integrity_check').all();
 if(checks.length!==1||checks[0].integrity_check!=='ok')throw new Error('SQLite integrity check failed.');
 if(db.prepare('PRAGMA foreign_key_check').get())throw new Error('SQLite foreign-key check failed.');
 const version=db.prepare("SELECT value FROM meta WHERE key='schema_version'").get()?.value;
 if(version!==SCHEMA_VERSION)throw new Error('Database schema version does not match this release.');
}

export function snapshotDatabase(source:string,destination:string,restore=false){
 const from=resolve(source),to=resolve(destination);
 if(from===to||!statSync(from).isFile())throw new Error('Source must be an existing database; destination must be different.');
 // A staging directory on the destination filesystem keeps partially written snapshots private.
 const staging=mkdtempSync(join(dirname(to),'.caelivren-snapshot-'));
 const staged=join(staging,'snapshot.sqlite');
 try{
  const db=new DatabaseSync(from,{readOnly:true});
  try{
   db.exec('PRAGMA busy_timeout=5000;');
   verify(db);
   db.prepare('VACUUM INTO ?').run(staged);
  }finally{db.close();}
  chmodSync(staged,0o600);
  const output=new DatabaseSync(staged);
  try{
   verify(output);
   if(restore){
    // Older snapshots may contain sessions revoked after the backup. Require fresh sign-in.
    output.exec('BEGIN IMMEDIATE;');
    try{
     output.prepare('UPDATE sessions SET revoked_at=? WHERE revoked_at IS NULL').run(new Date().toISOString());
     output.exec('DELETE FROM auth_challenges; COMMIT;');
    }catch(error){output.exec('ROLLBACK;');throw error;}
    verify(output);
   }
  }finally{output.close();}
  // Atomic publication, with EEXIST if the operator accidentally names an existing file.
  linkSync(staged,to);
 }finally{rmSync(staging,{recursive:true,force:true});}
}

const [command,source,destination,...extra]=process.argv.slice(2);
if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href){
 if(!['backup','restore'].includes(command)||!source||!destination||extra.length){
  console.error('Usage: npm run db:backup -- <source.sqlite> <new-backup.sqlite> or npm run db:restore -- <backup.sqlite> <new-database.sqlite>');
  process.exitCode=1;
 }else{
  try{snapshotDatabase(source,destination,command==='restore');console.log(JSON.stringify({status:'PASS',command,destination:resolve(destination),schema:SCHEMA_VERSION,integrity:'ok'}));}
  catch(error){console.error(error instanceof Error?error.message:'Database maintenance failed.');process.exitCode=1;}
 }
}
