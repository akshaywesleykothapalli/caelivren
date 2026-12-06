import type {Address,Hex} from 'viem';
export type InvoiceDraft={workspaceId:string;invoiceId:string;reference:string;account:Address;supplier:string;recipient:Address;floor:string;amount:string;linkedIntent:Hex|null};
export const INVOICE_DRAFT_EVENT='caelivren:invoice-draft';
