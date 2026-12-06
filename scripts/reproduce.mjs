/** F7: export this working tree's public source into a disposable folder and verify a clean install.
 * No commits, worktrees, user secrets, existing node_modules or build artifacts are reused in the export. */
import {spawnSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {copyFileSync,mkdirSync,mkdtempSync,readFileSync,writeFileSync,existsSync,rmSync,statfsSync} from 'node:fs';
import {resolve,dirname,join,delimiter,relative} from 'node:path';
const root=process.cwd(),nodeAt=process.argv.indexOf('--node');
const phaseAt=process.argv.indexOf('--phase');
const phase=phaseAt>=0?process.argv[phaseAt+1]:'F7';
if(!['F7','R5'].includes(phase))throw new Error('Expected F7 or R5 verification phase.');
const nodeBinary=nodeAt>=0?resolve(process.argv[nodeAt+1]??''):process.execPath;
if(!existsSync(nodeBinary))throw new Error('Requested Node runtime does not exist.');
const env={...process.env,PATH:dirname(nodeBinary)+delimiter+process.env.PATH,NEXT_TELEMETRY_DISABLED:'1'};
const disk=statfsSync(root);if(BigInt(disk.bavail)*BigInt(disk.bsize)<1500000000n)throw new Error('Clean-install verification needs at least 1.5 GB free disk space.');
// Test data and the local runtime stay inside this existing repository.
mkdirSync(join(root,'.tooling'),{recursive:true});
const folder=mkdtempSync(join(root,'.tooling/repro-'));
const git=spawnSync('git',['ls-files','--cached','--others','--exclude-standard','-z'],{cwd:root,encoding:'utf8'});if(git.status!==0)throw new Error('Cannot enumerate the existing repository.');
const files=[...new Set(git.stdout.split('\0').filter(Boolean))].filter(p=>!p.split('/').some(s=>s==='..')&&!p.startsWith('.claude/')&&!p.startsWith('.codex/')&&!p.startsWith('.agents/')&&!p.startsWith('.aws/')&&(!p.startsWith('.')||['.gitignore','.nvmrc','.env.example'].includes(p))).sort();
const manifest=[];
for(const file of files){const source=join(root,file),target=join(folder,file),bytes=readFileSync(source);mkdirSync(dirname(target),{recursive:true});copyFileSync(source,target);manifest.push({path:file,sha256:createHash('sha256').update(bytes).digest('hex')});}
const sourceDigest=createHash('sha256').update(JSON.stringify(manifest)).digest('hex');
writeFileSync(join(folder,'SOURCE-MANIFEST.json'),JSON.stringify({sourceDigest,files:manifest},null,2)+'\n');
const npmConfig=join(folder,'.npmrc');writeFileSync(npmConfig,'registry=https://registry.npmjs.org/\naudit=false\nfund=false\n');
env.npm_config_userconfig=npmConfig;env.npm_config_cache=join(root,'.tooling/npm-cache');
const checks=[],logFile=join(folder,'verification.log');
const run=(name,command,args)=>{
 console.log('Checking '+name+'…');const started=Date.now();const r=spawnSync(command,args,{cwd:folder,env,encoding:'utf8',maxBuffer:32*1024*1024});
 const output=(r.stdout??'')+(r.stderr??'')+(r.error?String(r.error):'');
 writeFileSync(logFile,'\n'+name+'\n'+output,{flag:'a'});checks.push({name,status:r.status===0?'PASS':'FAIL',exitCode:r.status,durationMs:Date.now()-started});console.log(name+': '+checks.at(-1).status);return r.status===0;
};
const nodeVersion=spawnSync(nodeBinary,['--version'],{encoding:'utf8'}).stdout.trim();
let success=false,failure=null;
try{
 success=run('Clean lockfile installation','npm',['ci','--prefer-offline','--no-audit','--no-fund']);
 if(success)success=run('Dependency advisory check','npm',['audit','--audit-level=moderate','--json']);
 if(success)for(const [name,script] of [['Contract compilation','contracts:compile'],['Application tests','test'],['Typecheck','typecheck'],['Contract invariants','test:contracts'],['Signing parity','test:parity'],['Production build','build']]){if(!run(name,'npm',['run',script])){success=false;break;}}
}catch(e){success=false;failure=String(e.message??e);}
finally{
 // Only generated directories inside this newly created export are removed. Source, manifest and log remain.
 for(const name of ['node_modules','.next','out','cache'])rmSync(join(folder,name),{recursive:true,force:true});
}
if(failure)writeFileSync(logFile,'\nVerification infrastructure error: '+failure+'\n',{flag:'a'});

const report={phase,mode:'clean source export of current uncommitted working tree; local checks only',checkedAt:new Date().toISOString(),node:nodeVersion,platform:process.platform,arch:process.arch,sourceDigest,fileCount:files.length,exportFolder:relative(root,folder),log:relative(root,logFile),reusedNodeModules:false,generatedOutputsRemoved:true,includedSecrets:false,failure,checks,status:success?'PASS':'FAIL',note:'This verifies the current working tree snapshot. A fresh Git checkout will contain these changes only after they are committed. No commit or push was performed.'};
const label=nodeVersion.replaceAll('.','-'),reportFile=join(root,'evidence',phase+'-reproducibility-'+label+'.json');
writeFileSync(reportFile,JSON.stringify(report,null,2)+'\n');console.log('Report: '+relative(root,reportFile));if(!success){console.error('Check the local verification log: '+relative(root,logFile));process.exitCode=1;}
