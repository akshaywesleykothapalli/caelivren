// Read-only eligibility check for PolicyRegistry.enroll signers (distinct, nonzero, not the account, no code).
import {writeFile} from 'node:fs/promises';
import {formatEther,getAddress,isAddress} from 'viem';
import {sepoliaClient} from '../src/adapters/bloxchain';
import {isProtectedWallet} from '../src/wallet/testnet';
const signers={treasury:'0x5456b67FB48489665A82Dc6eC18ae7d94F552eD3',supplier:'0x5988851532b4f80751A94E39C7B48814e7bC25B2',security:'0x38Db7522Ab25f11f1529D781602fA5D26fbC38Ed'} as const;
const other={account:'0xd23036Ce512D177D03268aea8d35e1202B98494b',owner:'0x6A1eF9a9BEd3416FcECB75e0F7E6C210B2Ab493f',broadcaster:'0x6E99Df9334aeA3988403Ee53abB2327741652dE6',recovery:'0x1Aa33f84062d115c710bF9423fe82EbC43328752'};
const c=sepoliaClient();const out:Record<string,unknown>={checkedAt:new Date().toISOString(),chainId:await c.getChainId(),blockNumber:(await c.getBlockNumber()).toString(),signers:{}};
const all=Object.values(signers).map(a=>a.toLowerCase());let ok=new Set(all).size===3;
for(const [role,a] of Object.entries(signers)){
 const valid=isAddress(a,{strict:true})&&getAddress(a)===a;
 const [code,nonce,bal]=await Promise.all([c.getCode({address:a}),c.getTransactionCount({address:a}),c.getBalance({address:a})]);
 const clash=Object.entries(other).filter(([,o])=>o.toLowerCase()===a.toLowerCase()).map(([k])=>k);
 if(isProtectedWallet(a))clash.push('protectedWallet');
 const pass=valid&&(!code||code==='0x')&&clash.length===0&&!/^0x0{40}$/i.test(a);ok&&=pass;
 (out.signers as any)[role]={address:a,checksumValid:valid,hasCode:!!code&&code!=='0x',nonce,testEth:formatEther(bal),clashesWith:clash,status:pass?'PASS':'FAIL'};
}
out.distinct=new Set(all).size===3;out.status=ok?'PASS':'FAIL';
out.scope='Public reads only. Signers must stay code-free until enroll; they sign typed data and never send transactions.';
await writeFile('evidence/policy-signers.json',JSON.stringify(out,null,2)+'\n');console.log(JSON.stringify(out,null,2));
