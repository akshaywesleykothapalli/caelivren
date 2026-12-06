/** Local operator only: dedicated test key in OS Keychain, never printed, argv, project files or browser. */
import {spawnSync,spawn} from 'node:child_process';
import {resolve} from 'node:path';
import {isAddress,getAddress} from 'viem';
import {generatePrivateKey,privateKeyToAccount} from 'viem/accounts';
const [action,raw,portArg='3014']=process.argv.slice(2);
if(process.platform!=='darwin'||!isAddress(raw??'')||!['provision','start'].includes(action))throw Error('Usage: node scripts/local-relay.mjs provision|start <Sepolia treasury address> [port]');
const account=getAddress(raw).toLowerCase(),port=Number(portArg);
if(!Number.isInteger(port)||port<1024||port>65535)throw Error('Invalid local port');
const bridge=resolve('scripts/relay-keychain.swift');
function call(mode,input){return spawnSync('swift',[bridge,mode,account],{input,encoding:'utf8',maxBuffer:4096});}
let keyRead=call('get');
if(keyRead.status===3&&action==='provision'){
 const key=generatePrivateKey();const result=call('put',key);
 if(result.status!==0)throw Error('Keychain did not save the dedicated test signer. No wallet was activated.');
 keyRead=call('get');
}
if(keyRead.status!==0||!/^0x[0-9a-fA-F]{64}$/.test(keyRead.stdout??''))throw Error('Dedicated test relay key unavailable; unlock local Keychain or provision first.');
const key=keyRead.stdout;
const broadcaster=privateKeyToAccount(key).address;
console.log(JSON.stringify({account,broadcaster,chainId:11155111,mode:'Dedicated test signer only; no transaction submitted'},null,2));
if(action==='start'){
 const origin='http://localhost:'+port;
 const child=spawn('npm',['run','start','--','--port',String(port)],{stdio:'inherit',env:{...process.env,APP_ORIGIN:origin,CAELIVREN_ORIGIN:origin,CAELIVREN_DB:process.env.CAELIVREN_DB??'.tooling/treasury-invoice-verification.sqlite',CAELIVREN_RELAY_ENABLED:'1',CAELIVREN_RELAY_ACCOUNT:account,CAELIVREN_RELAY_PRIVATE_KEY:key,SEPOLIA_RPC_URL:process.env.SEPOLIA_RPC_URL??'https://ethereum-sepolia-rpc.publicnode.com'}});
 process.on('SIGINT',()=>child.kill('SIGINT'));process.on('SIGTERM',()=>child.kill('SIGTERM'));child.on('exit',code=>process.exit(code??0));
}
