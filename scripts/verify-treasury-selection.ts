import {inspectTreasury} from '../src/server/treasury-config';
import {PUBLIC_SETUP} from '../src/setup/public-config';
import {writeFile} from 'node:fs/promises';
const scope=await inspectTreasury(PUBLIC_SETUP.account);
if(scope.account.toLowerCase()!==PUBLIC_SETUP.account.toLowerCase())throw Error('Account mismatch');
let rejected=false;try{await inspectTreasury(PUBLIC_SETUP.owner);}catch(e){if(!String(e).includes('official Sepolia Bloxchain clone'))throw e;rejected=true;}
if(!rejected)throw Error('Non-clone wallet was accepted');
const report={scope,nonCloneRejected:rejected,scopeNote:'Read-only public Sepolia validation; no second treasury or transaction performed.'};
await writeFile('evidence/TREASURY-SELECTION-LIVE.json',JSON.stringify(report,null,2)+'\n');
console.log(report);
