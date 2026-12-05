/**
 * SQLite persistence (docs/07). Built-in node:sqlite (Node >= 22.13), no extra dependency.
 * The database is a cache and audit log only: the executor's on-chain state is always authoritative.
 */
import {DatabaseSync} from 'node:sqlite';
import {readFileSync,mkdirSync} from 'node:fs';
import {resolve,dirname} from 'node:path';

let db:DatabaseSync|null=null;
export const SCHEMA_VERSION='CF-1-db-1';

/** spec/schema.sql made idempotent; plus a small meta table. */
function migrate(d:DatabaseSync){
 const sql=readFileSync('spec/schema.sql','utf8')
  .replace(/CREATE TABLE (\w+)/g,'CREATE TABLE IF NOT EXISTS $1')
  .replace(/CREATE INDEX (\w+)/g,'CREATE INDEX IF NOT EXISTS $1');
 d.exec(sql);
 d.exec(`CREATE TABLE IF NOT EXISTS meta (key TEXT PRIMARY KEY, value TEXT NOT NULL);
  INSERT OR IGNORE INTO meta(key,value) VALUES('schema_version','${SCHEMA_VERSION}');`);
}

export function getDb():DatabaseSync{
 if(db)return db;
 const file=process.env.CAELIVREN_DB??resolve(process.cwd(),'data/caelivren.sqlite');
 if(file!==':memory:')mkdirSync(dirname(file),{recursive:true});
 db=new DatabaseSync(file);
 db.exec('PRAGMA foreign_keys = ON;');
 if(file!==':memory:')db.exec('PRAGMA journal_mode = WAL;');
 migrate(db);
 return db;
}
/** Test hook: open a fresh in-memory database. */
export function resetDbForTests(){db=new DatabaseSync(':memory:');db.exec('PRAGMA foreign_keys = ON;');migrate(db);return db;}

export function tx<T>(fn:()=>T):T{
 const d=getDb();d.exec('BEGIN IMMEDIATE');
 try{const r=fn();d.exec('COMMIT');return r;}catch(e){d.exec('ROLLBACK');throw e;}
}
export const now=()=>new Date().toISOString();
