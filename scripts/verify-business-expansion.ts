/** Read-only Sepolia + isolated local SQLite business service verification. No wallet session, signature, or public write. */
import {PUBLIC_SETUP as S} from '../src/setup/public-config';
import {createBusinessWorkspace,workspaceDetail,createInvoice,verifyInvoicePayment,createSchedule,prepareDueOccurrence,updateSchedule} from '../src/server/business';
import {getDb,closeDb} from '../src/server/db';
import {randomUUID} from 'node:crypto';
import {writeFile} from 'node:fs/promises';
import {resolve} from 'node:path';
process.env.CAELIVREN_DB=resolve('.tooling/business-verify-'+randomUUID()+'.sqlite');
const steps:Record<string,unknown>[]=[];
try{
 const w=await createBusinessWorkspace(S.owner,{account:S.account,name:'Isolated verification'}) as {id:string};steps.push({name:'Real Bloxchain owner and account verification',pass:true});
 const i=await createInvoice(S.owner,{workspaceId:w.id,supplierName:'caelivren-supplier.eth',reference:'TEST-INVOICE',amountUsdc:'6'}) as {id:string};steps.push({name:'Real ENS and manifest validated; synthetic local invoice created',pass:true});
 await verifyInvoicePayment(S.owner,{workspaceId:w.id,invoiceId:i.id,txHash:'0xa7010ef91535393fbdf137b16a613c2d578e735988b820ae5dc3f4ce7ae79141'});steps.push({name:'Actual finalized historical settlement matches synthetic reconciliation test; no new payment',pass:true});
 let duplicate=false;try{await verifyInvoicePayment(S.owner,{workspaceId:w.id,invoiceId:i.id,txHash:'0xa7010ef91535393fbdf137b16a613c2d578e735988b820ae5dc3f4ce7ae79141'});}catch{duplicate=true;}if(!duplicate)throw Error('Duplicate payment accepted');steps.push({name:'Duplicate receipt rejected',pass:true});
 const s=await createSchedule(S.owner,{workspaceId:w.id,invoiceId:i.id,nextDue:new Date(Date.now()+86400000).toISOString(),intervalDays:30}) as {id:string};
 getDb().prepare('UPDATE business_schedules SET next_due=? WHERE id=?').run(new Date(Date.now()-1000).toISOString(),s.id);
 const due=await prepareDueOccurrence(S.owner,{workspaceId:w.id,scheduleId:s.id});if(due.status!=='REVIEW_REQUIRED')throw Error('Unexpected schedule result');await updateSchedule(S.owner,{workspaceId:w.id,scheduleId:s.id,status:'PAUSED'});
 const detail=await workspaceDetail(w.id,S.owner);if(detail.invoices.length!==1||detail.occurrences.length!==1)throw Error('Unexpected workspace detail');
 steps.push({name:'Isolated recurring due review and pause',pass:true});
 await writeFile('evidence/PRODUCT-EXPANSION-BUSINESS.json',JSON.stringify({mode:'service-level read-only public Sepolia and isolated disposable metadata; actor passed to internal functions, not a user-authenticated HTTP session; synthetic invoice reconciled against an existing matching receipt',status:'PASS',steps},null,2)+'\n');console.log('PASS',steps.length,'business service checks');
}finally{closeDb();}
