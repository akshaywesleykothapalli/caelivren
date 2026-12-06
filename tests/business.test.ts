import {describe,it,expect,beforeEach,vi} from 'vitest';
import {resetDbForTests,getDb} from '../src/server/db';
import type {Address} from 'viem';
const actor='0x0000000000000000000000000000000000000001' as Address,other='0x0000000000000000000000000000000000000002' as Address,account='0x0000000000000000000000000000000000000010' as Address,supplier='0x0000000000000000000000000000000000000020' as Address,token='0x0000000000000000000000000000000000000030' as Address;
vi.mock('../src/server/context',()=>({ctx:()=>({pc:{getBlock:async()=>({number:10n,hash:'0xabc'}),readContract:async()=>testIntent.finalStatus},tokenOut:token,tokenIn:token}),rpc:(fn:()=>unknown)=>fn()}));
vi.mock('../src/server/mutation',()=>({accountActor:async(a:string,s:string)=>{if(a!==account||s!==actor)throw Error('Not a participant');}}));
vi.mock('@bloxchain/sdk',()=>({GuardController:class{owner(){return actor;}},inspectAccount:async()=>({isAccount:true})}));
vi.mock('../src/server/suppliers',()=>({inspectSupplier:async()=>({name:'supplier.eth',address:supplier,digest:'0xabc',supplierSignerMatch:true,manifest:{acceptedOutputTokens:[token]}})}));
const testIntent=vi.hoisted(()=>({value:undefined as unknown,finalStatus:1}));
vi.mock('../src/server/intents',()=>({getIntent:async()=>testIntent.value}));
import {createBusinessWorkspace,workspaceDetail,createInvoice,createSchedule,prepareDueOccurrence,updateSchedule,listBusinessWorkspaces,materializeDueReviews,reviewOccurrenceInvoice,invoicePaymentDraft,bindInvoiceIntent,releaseCancelledInvoiceIntent} from '../src/server/business';
describe('local business operations',()=>{
 it('operator job creates no items when no schedule is due',()=>{expect(materializeDueReviews()).toEqual([]);expect(()=>materializeDueReviews(Date.now(),101)).toThrow();});
 it('operator job materializes a due review exactly once without a signer',async()=>{const w=await createBusinessWorkspace(actor,{account,name:'Worker'}) as {id:string};const i=await createInvoice(actor,{workspaceId:w.id,reference:'WORKER',supplierName:'supplier.eth',amountUsdc:'6'}) as {id:string};const s=await createSchedule(actor,{workspaceId:w.id,invoiceId:i.id,nextDue:new Date(Date.now()+86400000).toISOString(),intervalDays:30}) as {id:string};getDb().prepare('UPDATE business_schedules SET next_due=? WHERE id=?').run(new Date(Date.now()-1000).toISOString(),s.id);expect(materializeDueReviews()).toHaveLength(1);expect(materializeDueReviews()).toEqual([]);expect((await workspaceDetail(w.id,actor)).occurrences).toHaveLength(1);});
 beforeEach(()=>resetDbForTests());
 it('isolates data by account participation and creates only one named workspace',async()=>{const w=await createBusinessWorkspace(actor,{account,name:'Studio'}) as {id:string};expect((await createBusinessWorkspace(actor,{account,name:'Studio'}) as {id:string}).id).toBe(w.id);expect(await listBusinessWorkspaces(actor,account)).toHaveLength(1);await expect(workspaceDetail(w.id,other)).rejects.toThrow('Not a participant');await expect(createBusinessWorkspace(other,{account,name:'Other'})).rejects.toThrow('current governed owner');});
 it('verifies supplier terms, preserves invoice references, and refuses cross-workspace or duplicate schedule',async()=>{const a=await createBusinessWorkspace(actor,{account,name:'A'}) as {id:string};const b=await createBusinessWorkspace(actor,{account,name:'B'}) as {id:string};const p={workspaceId:a.id,reference:'INV-1',supplierName:'supplier.eth',amountUsdc:'6.25'};const i=await createInvoice(actor,p) as {id:string};await expect(createInvoice(actor,p)).rejects.toThrow('already exists');await expect(createInvoice(actor,{...p,reference:'INV-2',amountUsdc:'-1'})).rejects.toThrow();const nextDue=new Date(Date.now()+86400000).toISOString();await expect(createSchedule(actor,{workspaceId:b.id,invoiceId:i.id,nextDue,intervalDays:30})).rejects.toThrow('not in this workspace');const s=await createSchedule(actor,{workspaceId:a.id,invoiceId:i.id,nextDue,intervalDays:30}) as {id:string};await expect(createSchedule(actor,{workspaceId:a.id,invoiceId:i.id,nextDue,intervalDays:30})).rejects.toThrow('already');await expect(prepareDueOccurrence(actor,{workspaceId:a.id,scheduleId:s.id})).rejects.toThrow('not due');});
 it('due schedules create one review-only occurrence per date, and pause prevents new occurrences',async()=>{const w=await createBusinessWorkspace(actor,{account,name:'A'}) as {id:string};const i=await createInvoice(actor,{workspaceId:w.id,reference:'INV',supplierName:'supplier.eth',amountUsdc:'6'}) as {id:string};const s=await createSchedule(actor,{workspaceId:w.id,invoiceId:i.id,nextDue:new Date(Date.now()+86400000).toISOString(),intervalDays:1}) as {id:string};getDb().prepare('UPDATE business_schedules SET next_due=? WHERE id=?').run(new Date(Date.now()-1000).toISOString(),s.id);const x=await prepareDueOccurrence(actor,{workspaceId:w.id,scheduleId:s.id});expect(x.status).toBe('REVIEW_REQUIRED');expect((await workspaceDetail(w.id,actor)).occurrences).toHaveLength(1);expect(materializeDueReviews()).toEqual([]);await expect(prepareDueOccurrence(actor,{workspaceId:w.id,scheduleId:s.id})).rejects.toThrow('not due');await updateSchedule(actor,{workspaceId:w.id,scheduleId:s.id,status:'PAUSED'});getDb().prepare('UPDATE business_schedules SET next_due=? WHERE id=?').run(new Date(Date.now()-1000).toISOString(),s.id);await expect(prepareDueOccurrence(actor,{workspaceId:w.id,scheduleId:s.id})).rejects.toThrow('paused');});
});

it('reviews an occurrence into a distinct idempotent invoice, never the template invoice',async()=>{
 const w=await createBusinessWorkspace(actor,{account,name:'Recurrence'}) as {id:string};
 const t=await createInvoice(actor,{workspaceId:w.id,reference:'TEMPLATE',supplierName:'supplier.eth',amountUsdc:'6'}) as {id:string};
 const s=await createSchedule(actor,{workspaceId:w.id,invoiceId:t.id,nextDue:new Date(Date.now()+86400000).toISOString(),intervalDays:30}) as {id:string};
 getDb().prepare('UPDATE business_schedules SET next_due=? WHERE id=?').run(new Date(Date.now()-1000).toISOString(),s.id);
 const o=await prepareDueOccurrence(actor,{workspaceId:w.id,scheduleId:s.id});
 const i=await reviewOccurrenceInvoice(actor,{workspaceId:w.id,occurrenceId:o.id}) as {id:string};
 expect(i.id).not.toBe(t.id);
 expect((await reviewOccurrenceInvoice(actor,{workspaceId:w.id,occurrenceId:o.id}) as {id:string}).id).toBe(i.id);
 await expect(reviewOccurrenceInvoice(other,{workspaceId:w.id,occurrenceId:o.id})).rejects.toThrow('Not a participant');
 expect((await workspaceDetail(w.id,actor)).invoices).toHaveLength(2);
});

it('prepares invoice payment from authenticated anchored terms, binds one matching intent, rejects substitution and duplicates',async()=>{
 const w=await createBusinessWorkspace(actor,{account,name:'Direct'}) as {id:string};
 const i=await createInvoice(actor,{workspaceId:w.id,reference:'PAY-1',supplierName:'supplier.eth',amountUsdc:'6.25'}) as {id:string};
 const input={workspaceId:w.id,invoiceId:i.id,amountWeth:'0.00015'};
 const d=await invoicePaymentDraft(actor,input);expect(d.floor).toBe('6.25');expect(d.recipient).toBe(supplier);expect(d.account).toBe(account);expect(d.linkedIntent).toBeNull();
 await expect(invoicePaymentDraft(other,input)).rejects.toThrow('Not a participant');
 await expect(invoicePaymentDraft(actor,{...input,amountWeth:'0.00021'})).rejects.toThrow();
 const intentId='0x'+'a'.repeat(64);const hard={recipient:supplier,tokenIn:token,outputs:[{token,minAmount:6_250_000n}]};
 testIntent.value={account,status:'ACTIVE',hard:{...hard,outputs:[{token,minAmount:6_249_999n}]}};
 await expect(bindInvoiceIntent(actor,{...input,intentId})).rejects.toThrow('does not match');
 testIntent.value={account,status:'ACTIVE',hard};
 expect(await bindInvoiceIntent(actor,{...input,intentId})).toEqual({invoiceId:i.id,intentId});
 expect((await invoicePaymentDraft(actor,input)).linkedIntent).toBe(intentId);await expect(releaseCancelledInvoiceIntent(actor,input)).rejects.toThrow('Only a cancelled');
 await expect(bindInvoiceIntent(actor,{...input,intentId:'0x'+'b'.repeat(64)})).rejects.toThrow('already linked');
 const second=await createInvoice(actor,{workspaceId:w.id,reference:'PAY-2',supplierName:'supplier.eth',amountUsdc:'6.25'}) as {id:string};
 await expect(bindInvoiceIntent(actor,{...input,invoiceId:second.id,intentId})).rejects.toThrow('another invoice');
 testIntent.value={account,status:'CANCELLED',hard};testIntent.finalStatus=1;
 await expect(releaseCancelledInvoiceIntent(actor,input)).rejects.toThrow('finalized');
 testIntent.finalStatus=3;expect((await releaseCancelledInvoiceIntent(actor,input)).status).toBe('REPLACEMENT_ALLOWED');
 expect((await invoicePaymentDraft(actor,input)).linkedIntent).toBeNull();expect(getDb().prepare('SELECT * FROM business_invoice_cancelled_intents WHERE intent_id=?').get(intentId)).toBeDefined();
});
