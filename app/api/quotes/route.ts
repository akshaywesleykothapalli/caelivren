import {NextResponse} from 'next/server';
import {readLiveQuotes} from '@/src/adapters/uniswap';
export const dynamic='force-dynamic';let running=false;
export async function GET(){if(running)return NextResponse.json({error:'Quote check already running.'},{status:429});running=true;try{return NextResponse.json(await readLiveQuotes());}catch{return NextResponse.json({error:'Live quote read unavailable. No fixtures substituted.'},{status:503});}finally{running=false;}}
