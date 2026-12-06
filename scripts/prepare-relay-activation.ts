/** Read-only live preflight for a user-approved dedicated relay address; no keys accessed. */
import assert from 'node:assert/strict';
import {writeFile} from 'node:fs/promises';
import {getAddress,isAddress,type Address} from 'viem';
import {sepolia} from 'viem/chains';
import {ctx} from '../src/server/context';
import {inspectTreasury} from '../src/server/treasury-config';
import {checkRelayRotation,prepareRelayRotationRequest} from '../src/setup/relay-rotation';
import {PUBLIC_SETUP} from '../src/setup/public-config';
const [accountArg,nextArg]=process.argv.slice(2);assert(isAddress(accountArg)&&isAddress(nextArg));
const account=getAddress(accountArg),next=getAddress(nextArg),c=ctx(),scope=await inspectTreasury(account),original=await inspectTreasury(PUBLIC_SETUP.account);
assert.notEqual(account.toLowerCase(),original.account.toLowerCase());assert.equal(original.broadcaster.toLowerCase(),PUBLIC_SETUP.broadcaster.toLowerCase());
const candidateCode=await c.pc.getCode({address:next});assert(!candidateCode||candidateCode==='0x');
const cfg={chain:sepolia,account,owner:scope.owner,currentBroadcaster:scope.broadcaster,nextBroadcaster:next,recovery:scope.recovery,signers:scope.signers};
const state=await checkRelayRotation(c.pc,cfg);assert.equal(state.pendingId,null);
const request=await prepareRelayRotationRequest(c.pc,cfg);
const report={mode:'read-only Sepolia preflight; not signed or submitted',scope,original,relayCandidate:{address:next,code:candidateCode??'0x',balance:await c.pc.getBalance({address:next})},pendingId:state.pendingId,request:{...request,simulation:'PASS'},note:'Owner must review the zero-value direct role-change request. Existing treasury unaffected; no automatic permission migration.'};
await writeFile('evidence/RELAY-ACTIVATION-PREFLIGHT.json',JSON.stringify(report,(_k,v)=>typeof v==='bigint'?v.toString():v,2)+'\n');console.log(JSON.stringify({account,relay:next,oldBroadcaster:scope.broadcaster,request:report.request,balance:report.relayCandidate.balance},(_k,v)=>typeof v==='bigint'?v.toString():v,2));
