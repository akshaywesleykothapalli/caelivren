import { NextRequest,NextResponse } from 'next/server';
import { prepareAccountRequest } from '@/src/adapters/bloxchain';
import { isAddress,getAddress } from 'viem';
export const runtime='nodejs';
function trustedOrigin(req:NextRequest){
 const value=req.headers.get('origin');if(!value)return false;
 try{const origin=new URL(value);const host=req.headers.get('host');
 if(process.env.APP_ORIGIN)return origin.origin===new URL(process.env.APP_ORIGIN).origin&&origin.host===host;
 return origin.protocol==='http:'&&['127.0.0.1','localhost'].includes(origin.hostname)&&origin.host===host;
 }catch{return false;}
}
export async function POST(req:NextRequest){if(!trustedOrigin(req))return NextResponse.json({error:'Origin mismatch.'},{status:403});try{if(Number(req.headers.get('content-length')||0)>2048)throw new Error('Request too large.');const b=await req.json();if(![b.owner,b.broadcaster,b.recovery].every(a=>typeof a==='string'&&isAddress(a)&&!/^0x0{40}$/i.test(a)))throw new Error('Three valid nonzero wallet addresses are required.');return NextResponse.json(await prepareAccountRequest(getAddress(b.owner),getAddress(b.broadcaster),getAddress(b.recovery)));}catch(e){return NextResponse.json({error:e instanceof Error?e.message:'Invalid request.'},{status:400});}}
