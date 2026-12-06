import {mutation} from '@/src/server/mutation';
import {ok} from '@/src/server/errors';
import {prepareIntent} from '@/src/server/drafts';
import {toWire} from '@/src/server/codec';
export const runtime='nodejs';export const dynamic='force-dynamic';
export async function POST(req:Request){return mutation(req,async(_s,input,_key,rid)=>ok(toWire(await prepareIntent(input)) as Record<string,unknown>,201,rid));}
