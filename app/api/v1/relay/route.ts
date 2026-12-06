import {assertOrigin,assertCsrf,requireSession,rateLimit,trustedOrigin} from '@/src/server/auth';
import {handle,ok,body,ApiError} from '@/src/server/errors';
import {relayStatus,relaySignedPayment} from '@/src/server/relay';
export const runtime='nodejs';export const dynamic='force-dynamic';
function local(req:Request){const u=new URL(trustedOrigin(req));if(u.protocol!=='http:'||!['localhost','127.0.0.1','[::1]'].includes(u.hostname))throw new ApiError('GOVERNANCE_UNAVAILABLE','Local testnet relay is disabled on hosted origins.');}
export async function GET(req:Request){return handle(async rid=>{local(req);const s=requireSession(req);rateLimit('relay-status:'+s.id,12);return ok(await relayStatus(s.address,new URL(req.url).searchParams.get('account')),200,rid);});}
export async function POST(req:Request){return handle(async rid=>{local(req);assertOrigin(req);const s=requireSession(req);assertCsrf(req,s);rateLimit('relay-submit:'+s.id,5);try{return ok(await relaySignedPayment(s.address,await body(req) as Record<string,unknown>,s.id),200,rid);}catch(e){if(e instanceof ApiError)throw e;throw new ApiError('GOVERNANCE_UNAVAILABLE','Relay validation or simulation did not complete. Inspect relay status before any new request.');}});}
