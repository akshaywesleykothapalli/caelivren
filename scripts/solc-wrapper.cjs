#!/usr/bin/env node
const fs=require('node:fs');const path=require('node:path');const solc=require('solc');
if(process.argv.includes('--version')){process.stdout.write('solc, the solidity compiler commandline interface\nVersion: '+solc.version()+'\n');}
else if(process.argv.includes('--standard-json')){const input=fs.readFileSync(0,'utf8');const out=solc.compile(input,{import:(name)=>{for(const p of [name,path.join(process.cwd(),name),path.join(process.cwd(),'node_modules',name)]){try{return {contents:fs.readFileSync(p,'utf8')}}catch{}}return {error:'Import not found: '+name};}});process.stdout.write(out);}
else{process.stderr.write('Unsupported compiler arguments\n');process.exit(1);}
