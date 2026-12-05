import { NextRequest,NextResponse } from 'next/server';
import { integrationPreflight } from '@/src/adapters/bloxchain';
import { isAddress,type Address } from 'viem';
export const runtime='nodejs';export const dynamic='force-dynamic';
let running=false;
export async function GET(req:NextRequest){if(running)return NextResponse.json({error:'A check is already running.'},{status:429});const account=req.nextUrl.searchParams.get('account')||undefined;const name=req.nextUrl.searchParams.get('name')||undefined;if((account&&!isAddress(account))||(name&&(!/^[a-z0-9.-]+\.eth$/.test(name)||name.length>255)))return NextResponse.json({error:'Use a valid account address and ASCII .eth name.'},{status:400});running=true;try{return NextResponse.json(await integrationPreflight(account as Address|undefined,name));}catch{return NextResponse.json({error:'Integration check could not be prepared.'},{status:503});}finally{running=false;}}
