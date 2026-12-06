/** Local operator job: create only durable review items for explicitly active schedules. No wallet or payment API. */
import {materializeDueReviews} from '../src/server/business';
import {closeDb} from '../src/server/db';
const once=process.argv.includes('--once');
function poll(){const reviews=materializeDueReviews();console.log(JSON.stringify({mode:'review-only',generated:reviews.length,at:new Date().toISOString()}));}
if(once){try{poll();}finally{closeDb();}}else{
 poll();const timer=setInterval(()=>{try{poll();}catch(e){console.error('Review queue poll failed; will retry:',(e as Error).message);}},60000);
 for(const signal of ['SIGINT','SIGTERM'] as const)process.once(signal,()=>{clearInterval(timer);closeDb();process.exit(0);});
}
