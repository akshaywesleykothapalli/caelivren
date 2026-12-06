/**
 * SQLite persistence (docs/07). Built-in node:sqlite (Node >= 22.13), no extra dependency.
 * The database is a cache and audit log only: the executor's on-chain state is always authoritative.
 */
import {DatabaseSync} from 'node:sqlite';
import {readFileSync,mkdirSync,existsSync} from 'node:fs';
import {resolve,dirname} from 'node:path';

let db:DatabaseSync|null=null;
export const SCHEMA_VERSION='CF-1-db-6';

/** spec/schema.sql made idempotent; plus a small meta table. */
function migrate(d:DatabaseSync){
 const sql=readFileSync('spec/schema.sql','utf8')
  .replace(/CREATE TABLE (\w+)/g,'CREATE TABLE IF NOT EXISTS $1')
  .replace(/CREATE INDEX (\w+)/g,'CREATE INDEX IF NOT EXISTS $1').replace('PRAGMA journal_mode = WAL;','');
 d.exec(sql);
 const columns=d.prepare('PRAGMA table_info(sessions)').all() as {name:string}[];
 if(!columns.some(c=>c.name==='audience'))d.exec("ALTER TABLE sessions ADD COLUMN audience TEXT NOT NULL DEFAULT '';");
 d.exec(`CREATE TABLE IF NOT EXISTS meta (key TEXT PRIMARY KEY, value TEXT NOT NULL);
  INSERT INTO meta(key,value) VALUES('schema_version','${SCHEMA_VERSION}') ON CONFLICT(key) DO UPDATE SET value=excluded.value;`);
}

export function getDb():DatabaseSync{
 if(db)return db;
 const file=process.env.CAELIVREN_DB||resolve(process.cwd(),'data/caelivren.sqlite');
 if(file!==':memory:')mkdirSync(dirname(file),{recursive:true});
 const opened=new DatabaseSync(file);
 try{
  opened.exec('PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 5000;');
  if(file!==':memory:')opened.exec('PRAGMA journal_mode = WAL;');
  const hasMeta=opened.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='meta'").get();
  const previous=hasMeta?(opened.prepare("SELECT value FROM meta WHERE key='schema_version'").get() as {value:string}|undefined)?.value:undefined;
  if(previous&&previous!=='CF-1-db-1'&&previous!=='CF-1-db-2'&&previous!=='CF-1-db-3'&&previous!=='CF-1-db-4'&&previous!=='CF-1-db-5'&&previous!==SCHEMA_VERSION)throw new Error('Unsupported database schema version; refusing automatic migration.');
  if(file!==':memory:'&&previous&&previous!==SCHEMA_VERSION){
   const backup=file+'.before-'+SCHEMA_VERSION+'.sqlite';
   if(!existsSync(backup))opened.exec("VACUUM INTO '"+backup.replaceAll("'","''")+"';");
  }
  opened.exec('BEGIN IMMEDIATE');
  try{migrate(opened);opened.exec('COMMIT');}catch(e){opened.exec('ROLLBACK');throw e;}
  db=opened;
 }catch(e){opened.close();throw e;}
 return db;
}
/** Close before backup/restore or restart tests. No pending transaction may be active. */
export function closeDb(){db?.close();db=null;}
/** Test hook: open a fresh in-memory database. */
export function resetDbForTests(){closeDb();db=new DatabaseSync(':memory:');db.exec('PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 5000;');migrate(db);return db;}

export function tx<T>(fn:()=>T):T{
 const d=getDb();d.exec('BEGIN IMMEDIATE');
 try{const r=fn();d.exec('COMMIT');return r;}catch(e){d.exec('ROLLBACK');throw e;}
}
export const now=()=>new Date().toISOString();
