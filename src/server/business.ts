/** Local, session-gated business metadata. No schedule or invoice grants transaction authority. */
import {randomUUID} from 'node:crypto';
import {getAddress,isAddress,decodeEventLog,parseUnits,type Address,type Hex} from 'viem';
import {GuardController,inspectAccount} from '@bloxchain/sdk';
import {sepolia} from 'viem/chains';
import {getDb,now,tx} from './db';
import {ctx,rpc} from './context';
import {accountActor} from './mutation';
import {ApiError} from './errors';
import {inspectSupplier} from './suppliers';
import {getIntent} from './intents';
import {parseBounds,DEFAULT_BOUNDS} from '../protocol/payment-bounds';
import {parseEther} from 'viem';
type Workspace={id:string;account:Address;owner:Address;name:string;created_at:string};
const string=(v:unknown,max:number)=>{if(typeof v!=='string'||!v.trim()||v.length>max)throw new ApiError('INVALID_SCHEMA','Invalid text field');return v.trim();};
export async function workspaceFor(id:unknown,actor:Address){
 if(typeof id!=='string'||!/^[-a-f0-9]{36}$/.test(id))throw new ApiError('INVALID_SCHEMA','Workspace id required');
 const w=getDb().prepare('SELECT * FROM business_workspaces WHERE id=?').get(id) as Workspace|undefined;
 if(!w)throw new ApiError('NOT_FOUND','Workspace not found');
 await accountActor(w.account,actor);return w;
}
export async function listBusinessWorkspaces(actor:Address,accountRaw:unknown){
 if(typeof accountRaw!=='string'||!isAddress(accountRaw))throw new ApiError('INVALID_SCHEMA','Governed account required');
 const account=getAddress(accountRaw);await accountActor(account,actor);
 return getDb().prepare('SELECT * FROM business_workspaces WHERE account=? ORDER BY created_at').all(account.toLowerCase());
}
export async function createBusinessWorkspace(actor:Address,input:Record<string,unknown>){
 const accountRaw=input.account;if(typeof accountRaw!=='string'||!isAddress(accountRaw))throw new ApiError('INVALID_SCHEMA','Governed account required');
 const account=getAddress(accountRaw),name=string(input.name,80);const c=ctx();const inspected=await rpc(()=>inspectAccount(c.pc,account));if(!inspected.isAccount)throw new ApiError('HARD_CONSTRAINT','Account is not a verified Bloxchain account.');const g=new GuardController(c.pc,undefined,account,sepolia);const owner=await rpc(()=>g.owner());
 if(owner.toLowerCase()!==actor.toLowerCase())throw new ApiError('AUTHORITY_MISMATCH','Only the current governed owner can create its workspace.');
 const db=getDb();const existing=db.prepare('SELECT * FROM business_workspaces WHERE account=? AND name=?').get(account.toLowerCase(),name);if(existing)return existing;
 const id=randomUUID();db.prepare('INSERT INTO business_workspaces VALUES(?,?,?,?,?)').run(id,account.toLowerCase(),actor.toLowerCase(),name,now());return db.prepare('SELECT * FROM business_workspaces WHERE id=?').get(id);
}
export async function workspaceDetail(id:unknown,actor:Address){
 const w=await workspaceFor(id,actor);const invoices=getDb().prepare('SELECT i.*,p.tx_hash,p.received_usdc,p.verified_block,b.intent_id AS bound_intent_id FROM business_invoices i LEFT JOIN business_invoice_payments p ON p.invoice_id=i.id LEFT JOIN business_invoice_intents b ON b.invoice_id=i.id WHERE i.workspace_id=? ORDER BY i.created_at').all(w.id);const schedules=getDb().prepare('SELECT * FROM business_schedules WHERE workspace_id=? ORDER BY next_due').all(w.id);
 const occurrences=getDb().prepare("SELECT o.*,i.reference AS template_reference,i.supplier_name,i.amount_usdc,generated.id AS generated_invoice_id,p.tx_hash FROM business_schedule_occurrences o JOIN business_schedules s ON s.id=o.schedule_id JOIN business_invoices i ON i.id=s.invoice_id LEFT JOIN business_invoices generated ON generated.workspace_id=s.workspace_id AND generated.reference='RECUR-'||o.id LEFT JOIN business_invoice_payments p ON p.invoice_id=generated.id WHERE s.workspace_id=? ORDER BY o.due_at DESC").all(w.id);return {workspace:w,invoices,schedules,occurrences};
}
export async function createInvoice(actor:Address,input:Record<string,unknown>){
 const w=await workspaceFor(input.workspaceId,actor),ref=string(input.reference,100),amount=string(input.amountUsdc,20);if(ref.startsWith('RECUR-'))throw new ApiError('INVALID_SCHEMA','RECUR- references are reserved for scheduled reviews');
 if(!/^\d{1,6}(?:\.\d{1,6})?$/.test(amount)||Number(amount)<=0)throw new ApiError('INVALID_SCHEMA','Positive exact test USDC invoice amount required');
 const supplier=await inspectSupplier(input.supplierName,w.account);const c=ctx();if(!supplier.manifest.acceptedOutputTokens.some(t=>t.toLowerCase()===c.tokenOut.toLowerCase()))throw new ApiError('HARD_CONSTRAINT','Supplier does not accept configured test USDC');
 const db=getDb();const found=db.prepare('SELECT * FROM business_invoices WHERE workspace_id=? AND reference=?').get(w.id,ref);if(found)throw new ApiError('IDEMPOTENCY_CONFLICT','Invoice reference already exists');
 const id=randomUUID();db.prepare('INSERT INTO business_invoices VALUES(?,?,?,?,?,?,?,?)').run(id,w.id,supplier.name,supplier.address.toLowerCase(),supplier.digest!,ref,amount,now());return db.prepare('SELECT * FROM business_invoices WHERE id=?').get(id);
}
export async function createSchedule(actor:Address,input:Record<string,unknown>){
 const w=await workspaceFor(input.workspaceId,actor);const invoiceId=string(input.invoiceId,36);const invoice=getDb().prepare('SELECT id FROM business_invoices WHERE id=? AND workspace_id=?').get(invoiceId,w.id);if(!invoice)throw new ApiError('NOT_FOUND','Invoice not in this workspace');
 const interval=input.intervalDays,due=string(input.nextDue,32);const time=Date.parse(due);
 if(!Number.isInteger(interval)||Number(interval)<1||Number(interval)>365||!Number.isFinite(time)||time<=Date.now())throw new ApiError('INVALID_SCHEMA','Choose a future due date and interval of 1–365 days.');
 const db=getDb();if(db.prepare('SELECT id FROM business_schedules WHERE workspace_id=? AND invoice_id=?').get(w.id,invoiceId))throw new ApiError('IDEMPOTENCY_CONFLICT','Invoice already has a schedule');
 const id=randomUUID();db.prepare('INSERT INTO business_schedules VALUES(?,?,?,?,?,?,?)').run(id,w.id,invoiceId,new Date(time).toISOString(),Number(interval),'ACTIVE',now());return db.prepare('SELECT * FROM business_schedules WHERE id=?').get(id);
}
export async function updateSchedule(actor:Address,input:Record<string,unknown>){
 const w=await workspaceFor(input.workspaceId,actor),id=string(input.scheduleId,36);const status=input.status;if(status!=='ACTIVE'&&status!=='PAUSED')throw new ApiError('INVALID_SCHEMA','Invalid schedule status');
 const r=getDb().prepare('UPDATE business_schedules SET status=? WHERE id=? AND workspace_id=?').run(status,id,w.id);if(r.changes!==1)throw new ApiError('NOT_FOUND','Schedule not found');return {id,status};
}


/** Link a real finalized, measured executor payment to exactly one local invoice. */
export async function verifyInvoicePayment(actor:Address,input:Record<string,unknown>){
 const w=await workspaceFor(input.workspaceId,actor),invoiceId=string(input.invoiceId,36),hash=string(input.txHash,66);
 if(!/^0x[0-9a-fA-F]{64}$/.test(hash))throw new ApiError('INVALID_SCHEMA','Transaction hash required');
 const i=getDb().prepare('SELECT * FROM business_invoices WHERE id=? AND workspace_id=?').get(invoiceId,w.id) as {supplier_address:string;amount_usdc:string}|undefined;if(!i)throw new ApiError('NOT_FOUND','Invoice not in workspace');
 const c=ctx(),finalized=await rpc(()=>c.pc.getBlock({blockTag:'finalized'})),r=await rpc(()=>c.pc.getTransactionReceipt({hash:hash as Hex}));
 if(r.status!=='success'||r.blockNumber>finalized.number||(await rpc(()=>c.pc.getBlock({blockNumber:r.blockNumber}))).hash!==r.blockHash)throw new ApiError('HARD_CONSTRAINT','Receipt is failed or not finalized');
 const matches=r.logs.filter(l=>l.address.toLowerCase()===c.executor.toLowerCase()).flatMap(l=>{try{return [decodeEventLog({abi:c.executorAbi,data:l.data,topics:l.topics})]}catch{return [];}}).filter(e=>e.eventName==='IntentSettled');
 const found=matches.find(e=>{const a=e.args as unknown as {account:Address;recipient:Address;tokenOut:Address;amountOut:bigint};return a.account.toLowerCase()===w.account.toLowerCase()&&a.recipient.toLowerCase()===i.supplier_address.toLowerCase()&&a.tokenOut.toLowerCase()===c.tokenOut.toLowerCase()&&a.amountOut>=parseUnits(i.amount_usdc,6);});
 if(!found)throw new ApiError('HARD_CONSTRAINT','No matching finalized settlement for this invoice');
 const a=found.args as unknown as {intentId:Hex;amountOut:bigint};const linked=getDb().prepare('SELECT intent_id FROM business_invoice_intents WHERE invoice_id=?').get(invoiceId) as {intent_id:string}|undefined;if(linked&&linked.intent_id.toLowerCase()!==a.intentId.toLowerCase())throw new ApiError('HARD_CONSTRAINT','Settlement is not the invoice-linked intent');const other=getDb().prepare('SELECT invoice_id FROM business_invoice_intents WHERE intent_id=?').get(a.intentId.toLowerCase()) as {invoice_id:string}|undefined;if(other&&other.invoice_id!==invoiceId)throw new ApiError('IDEMPOTENCY_CONFLICT','Intent is linked to a different invoice');const status=await rpc(()=>c.pc.readContract({address:c.executor,abi:c.executorAbi,functionName:'status',args:[a.intentId],blockNumber:finalized.number}));
 if(Number(status)!==2)throw new ApiError('HARD_CONSTRAINT','Intent not settled at finality');
 const db=getDb();if(db.prepare('SELECT invoice_id FROM business_invoice_payments WHERE invoice_id=? OR tx_hash=?').get(invoiceId,hash.toLowerCase()))throw new ApiError('IDEMPOTENCY_CONFLICT','Invoice or receipt already linked');
 db.prepare('INSERT INTO business_invoice_payments VALUES(?,?,?,?,?,?)').run(invoiceId,hash.toLowerCase(),a.intentId,a.amountOut.toString(),finalized.number.toString(),now());return {invoiceId,hash,status:'VERIFIED'};
}
/** Atomic due-item materialization. This deliberately cannot access any wallet or chain write client. */
function materializeDue(id:string,workspaceId:string,at:number){
 const db=getDb(),s=db.prepare('SELECT * FROM business_schedules WHERE id=? AND workspace_id=?').get(id,workspaceId) as {status:string;next_due:string;interval_days:number;invoice_id:string}|undefined;
 if(!s)throw new ApiError('NOT_FOUND','Schedule not in this workspace');
 if(s.status!=='ACTIVE'||Date.parse(s.next_due)>at)throw new ApiError('HARD_CONSTRAINT','Schedule is paused or not due');
 const occurrence=randomUUID();db.prepare('INSERT INTO business_schedule_occurrences VALUES(?,?,?,?)').run(occurrence,id,s.next_due,now());
 const next=new Date(Date.parse(s.next_due)+s.interval_days*86400000).toISOString();
 db.prepare('UPDATE business_schedules SET next_due=? WHERE id=?').run(next,id);
 return {id:occurrence,dueAt:s.next_due,nextDue:next,invoiceId:s.invoice_id,status:'REVIEW_REQUIRED',note:'Review item only. No intent, signature or transaction created.'};
}
export async function prepareDueOccurrence(actor:Address,input:Record<string,unknown>){
 const w=await workspaceFor(input.workspaceId,actor),id=string(input.scheduleId,36);
 return tx(()=>materializeDue(id,w.id,Date.now()));
}
/** Operator worker queues due review items only. Limit one occurrence per schedule per poll; no private keys. */
export function materializeDueReviews(at=Date.now(),maximum=25){
 if(!Number.isInteger(maximum)||maximum<1||maximum>100||!Number.isSafeInteger(at))throw new Error('Invalid review batch');
 return tx(()=>{const rows=getDb().prepare("SELECT id,workspace_id FROM business_schedules WHERE status='ACTIVE' AND next_due<=? ORDER BY next_due,id LIMIT ?").all(new Date(at).toISOString(),maximum) as {id:string;workspace_id:string}[];return rows.map(row=>materializeDue(row.id,row.workspace_id,at));});
}

/** Explicit operator review converts one occurrence into its own payable invoice.
 * Re-check identity and current terms before creating metadata. Never creates a payment or signature.
 */
export async function reviewOccurrenceInvoice(actor:Address,input:Record<string,unknown>){
 const w=await workspaceFor(input.workspaceId,actor),id=string(input.occurrenceId,36);
 const row=getDb().prepare('SELECT i.supplier_name,i.supplier_address,i.amount_usdc FROM business_schedule_occurrences o JOIN business_schedules s ON s.id=o.schedule_id JOIN business_invoices i ON i.id=s.invoice_id WHERE o.id=? AND s.workspace_id=?').get(id,w.id) as {supplier_name:string;supplier_address:string;amount_usdc:string}|undefined;
 if(!row)throw new ApiError('NOT_FOUND','Due review not found in this workspace');
 const supplier=await inspectSupplier(row.supplier_name,w.account),c=ctx();
 if(supplier.address.toLowerCase()!==row.supplier_address.toLowerCase()||!supplier.manifest.acceptedOutputTokens.some(t=>t.toLowerCase()===c.tokenOut.toLowerCase()))throw new ApiError('HARD_CONSTRAINT','Supplier identity or payment terms changed. Stop and review a new invoice.');
 return tx(()=>{const db=getDb(),reference='RECUR-'+id,existing=db.prepare('SELECT * FROM business_invoices WHERE workspace_id=? AND reference=?').get(w.id,reference);
 if(existing)return existing;
 const invoiceId=randomUUID();db.prepare('INSERT INTO business_invoices VALUES(?,?,?,?,?,?,?,?)').run(invoiceId,w.id,supplier.name,supplier.address.toLowerCase(),supplier.digest!,reference,row.amount_usdc,now());return db.prepare('SELECT * FROM business_invoices WHERE id=?').get(invoiceId);});
}

type PaymentInvoice={id:string;reference:string;supplier_name:string;supplier_address:Address;amount_usdc:string};
async function invoiceForPayment(actor:Address,input:Record<string,unknown>){
 const w=await workspaceFor(input.workspaceId,actor),id=string(input.invoiceId,36);
 const i=getDb().prepare('SELECT * FROM business_invoices WHERE id=? AND workspace_id=?').get(id,w.id) as PaymentInvoice|undefined;
 if(!i)throw new ApiError('NOT_FOUND','Invoice not found in this workspace');
 if(getDb().prepare('SELECT invoice_id FROM business_invoice_payments WHERE invoice_id=?').get(id))throw new ApiError('IDEMPOTENCY_CONFLICT','Invoice already has a verified payment');
 return {w,i};
}
export async function invoicePaymentDraft(actor:Address,input:Record<string,unknown>){
 const {w,i}=await invoiceForPayment(actor,input),linked=getDb().prepare('SELECT intent_id FROM business_invoice_intents WHERE invoice_id=?').get(i.id) as {intent_id:Hex}|undefined;
 const supplier=await inspectSupplier(i.supplier_name,w.account);
 if(!supplier.supplierSignerMatch||supplier.address.toLowerCase()!==i.supplier_address.toLowerCase()||!supplier.manifest.acceptedOutputTokens.some(t=>t.toLowerCase()===ctx().tokenOut.toLowerCase()))throw new ApiError('HARD_CONSTRAINT','Invoice supplier or current enrolled authority does not match');
 const amount=string(input.amountWeth,24);if(!/^0\.\d{1,18}$/.test(amount))throw new ApiError('INVALID_SCHEMA','Exact decimal WETH input required');
 try{parseBounds({...DEFAULT_BOUNDS,floor:i.amount_usdc},parseEther(amount));}catch{throw new ApiError('OUT_OF_BOUNDS','Invoice or input amount is outside the supported Sepolia payment envelope.');}
 return {workspaceId:w.id,invoiceId:i.id,reference:i.reference,account:w.account,supplier:i.supplier_name,recipient:i.supplier_address,floor:i.amount_usdc,amount,linkedIntent:linked?.intent_id??null};
}
export async function bindInvoiceIntent(actor:Address,input:Record<string,unknown>){
 const {w,i}=await invoiceForPayment(actor,input),id=string(input.intentId,66) as Hex;
 const intent=await getIntent(id),c=ctx();
 if(intent.account.toLowerCase()!==w.account.toLowerCase()||intent.hard.recipient.toLowerCase()!==i.supplier_address.toLowerCase()||intent.hard.tokenIn.toLowerCase()!==c.tokenIn.toLowerCase()||intent.hard.outputs.length!==1||intent.hard.outputs[0].token.toLowerCase()!==c.tokenOut.toLowerCase()||intent.hard.outputs[0].minAmount<parseUnits(i.amount_usdc,6)||!['ACTIVE','SETTLED'].includes(intent.status))throw new ApiError('HARD_CONSTRAINT','Registered intent does not match this invoice');
 return tx(()=>{const d=getDb(),old=d.prepare('SELECT intent_id FROM business_invoice_intents WHERE invoice_id=?').get(i.id) as {intent_id:string}|undefined;if(old&&old.intent_id.toLowerCase()!==id.toLowerCase())throw new ApiError('IDEMPOTENCY_CONFLICT','Invoice already linked to another intent');const duplicate=d.prepare('SELECT invoice_id FROM business_invoice_intents WHERE intent_id=?').get(id.toLowerCase()) as {invoice_id:string}|undefined;if(duplicate&&duplicate.invoice_id!==i.id)throw new ApiError('IDEMPOTENCY_CONFLICT','Intent already linked to another invoice');if(!old)d.prepare('INSERT INTO business_invoice_intents VALUES(?,?,?)').run(i.id,id.toLowerCase(),now());return {invoiceId:i.id,intentId:id};});
}

/** Only canonical, finalized cancellation permits a replacement; expired active intents remain bound. */
export async function releaseCancelledInvoiceIntent(actor:Address,input:Record<string,unknown>){
 const {w,i}=await invoiceForPayment(actor,input),linked=getDb().prepare('SELECT intent_id FROM business_invoice_intents WHERE invoice_id=?').get(i.id) as {intent_id:Hex}|undefined;
 if(!linked)throw new ApiError('NOT_FOUND','Invoice has no linked intent');
 const intent=await getIntent(linked.intent_id),c=ctx();
 if(intent.account.toLowerCase()!==w.account.toLowerCase()||intent.status!=='CANCELLED')throw new ApiError('HARD_CONSTRAINT','Only a cancelled linked intent can be released');
 const finalized=await rpc(()=>c.pc.getBlock({blockTag:'finalized'}));
 const status=await rpc(()=>c.pc.readContract({address:c.executor,abi:c.executorAbi,functionName:'status',args:[linked.intent_id],blockNumber:finalized.number}));
 if(Number(status)!==3||(await rpc(()=>c.pc.getBlock({blockNumber:finalized.number}))).hash!==finalized.hash)throw new ApiError('HARD_CONSTRAINT','Cancellation must be finalized on the canonical chain');
 return tx(()=>{const d=getDb(),removed=d.prepare('DELETE FROM business_invoice_intents WHERE invoice_id=? AND intent_id=?').run(i.id,linked.intent_id);if(removed.changes!==1)throw new ApiError('IDEMPOTENCY_CONFLICT','Invoice link changed; refresh');
 d.prepare('INSERT INTO business_invoice_cancelled_intents VALUES(?,?,?,?)').run(linked.intent_id,i.id,finalized.number.toString(),now());return {invoiceId:i.id,cancelledIntent:linked.intent_id,status:'REPLACEMENT_ALLOWED'};});
}
