/** Read-only prior-wallet comparison; never logs or persists the supplied identity. */
import {sepoliaClient} from '../src/adapters/bloxchain';
import {isProtectedWallet} from '../src/wallet/testnet';
const names=process.argv.slice(2);
if(!names.length)throw new Error('Pass an optional ENS name privately to check its protection status.');
const client=sepoliaClient();
for(const name of names){try{const address=await client.getEnsAddress({name});console.log(JSON.stringify({resolved:!!address,excluded:address?isProtectedWallet(address):false}));}catch{console.log(JSON.stringify({status:'RESOLUTION_UNAVAILABLE'}));}}
