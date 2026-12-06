import {afterEach,describe,expect,it} from 'vitest';
import {DatabaseSync} from 'node:sqlite';
import {mkdtempSync,rmSync,statSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {snapshotDatabase} from '../scripts/database-maintenance';
import {closeDb,getDb} from '../src/server/db';

const original=process.env.CAELIVREN_DB;
let directory:string|undefined;
afterEach(()=>{
 closeDb();
 if(original===undefined)delete process.env.CAELIVREN_DB;else process.env.CAELIVREN_DB=original;
 if(directory)rmSync(directory,{recursive:true,force:true});
 directory=undefined;
});

describe('SQLite backup and restore',()=>{
 it('includes committed WAL state, preserves the source, and revokes restored sessions',()=>{
  directory=mkdtempSync(join(tmpdir(),'caelivren-db-test-'));
  const source=join(directory,'source.sqlite'),backup=join(directory,'backup.sqlite'),restored=join(directory,'restored.sqlite');
  process.env.CAELIVREN_DB=source;
  const db=getDb();
  db.prepare('INSERT INTO sessions VALUES(?,?,?,?,?,?,?)').run('test-session','0x0000000000000000000000000000000000000001','11155111','2026-01-01','2027-01-01',null,'https://example.com');
  snapshotDatabase(source,backup);
  expect(statSync(backup).mode&0o777).toBe(0o600);
  expect(()=>snapshotDatabase(source,backup)).toThrow();
  snapshotDatabase(backup,restored,true);
  const output=new DatabaseSync(restored,{readOnly:true});
  try{
   expect(output.prepare('SELECT revoked_at FROM sessions').get()?.revoked_at).toBeTruthy();
   expect(db.prepare('SELECT revoked_at FROM sessions').get()?.revoked_at).toBeNull();
   expect(output.prepare('PRAGMA integrity_check').get()?.integrity_check).toBe('ok');
  }finally{output.close();}
 });
});
