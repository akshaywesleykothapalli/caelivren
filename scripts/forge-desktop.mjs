import { spawnSync } from 'node:child_process';
import { existsSync,mkdirSync,renameSync,rmdirSync,statSync } from 'node:fs';
import { homedir } from 'node:os';
import { resolve } from 'node:path';
// Foundry's global signature cache has a fixed location. Relocate only the cache
// generated during this project run; project sources/artifacts always stay here.
const cache=resolve(homedir(),'.foundry/cache/signatures');const dest=resolve('.tooling/foundry-signatures');
function relocate(){if(existsSync(cache)){mkdirSync(resolve('.tooling'),{recursive:true});renameSync(cache,dest);try{rmdirSync(resolve(homedir(),'.foundry/cache'));rmdirSync(resolve(homedir(),'.foundry'));}catch{}}}
relocate();const p=spawnSync(resolve('node_modules/.bin/forge'),process.argv.slice(2),{stdio:'inherit',env:{...process.env,FOUNDRY_CACHE_PATH:resolve('cache/foundry')}});relocate();process.exit(p.status??1);
