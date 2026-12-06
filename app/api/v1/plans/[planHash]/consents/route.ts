import {mutation} from '@/src/server/mutation';
import {handle,ok,body,ApiError} from '@/src/server/errors';
export const runtime='nodejs';export const dynamic='force-dynamic';
import {submitConsent,consentsFor} from '@/src/server/plans';
import {toWire} from '@/src/server/codec';
import type {Hex} from 'viem';
export async function POST(req:Request,{params}:{params:Promise<{planHash:string}>}){return mutation(req,async (_session,input,key,rid)=>{const {planHash}=await params;const b=input as {delta?:unknown;signature?:unknown};
 const r=await submitConsent(planHash as Hex,{delta:b.delta,signature:b.signature},rid);return ok(r,r.stored?201:200,rid);});}
export async function GET(_r:Request,{params}:{params:Promise<{planHash:string}>}){return handle(async rid=>{const {planHash}=await params;
 // Public reads redact signatures (docs/08 participant rules).
 return ok({consents:consentsFor(planHash as Hex).map(c=>toWire({digest:c.digest,authority:c.delta.authority,kind:c.delta.kind,oldValue:c.delta.oldValue,newValue:c.delta.newValue,validUntil:c.delta.validUntil,createdAt:c.createdAt}))},200,rid);});}
