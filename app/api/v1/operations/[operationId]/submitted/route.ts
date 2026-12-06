import {mutation} from '@/src/server/mutation';
import {handle,ok,body,ApiError} from '@/src/server/errors';
export const runtime='nodejs';export const dynamic='force-dynamic';
import {markSubmitted} from '@/src/server/plans';
export async function POST(req:Request,{params}:{params:Promise<{operationId:string}>}){return mutation(req,async (_session,input,key,rid)=>{const {operationId}=await params;const b=input as {txHash?:unknown};
 markSubmitted(operationId,String(b.txHash??''));return ok({operationId,status:'SUBMITTED',note:'Recorded. Settlement is confirmed only after GET /operations shows CONFIRMED.'},202,rid);});}
