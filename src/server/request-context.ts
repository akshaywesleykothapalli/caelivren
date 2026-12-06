import {AsyncLocalStorage} from 'node:async_hooks';
const requests=new AsyncLocalStorage<{sessionId:string}>();
/** Service scripts use an isolated local namespace; HTTP handlers always install a verified session. */
export const requestSessionId=()=>requests.getStore()?.sessionId??'local';
export const withRequestSession=<T>(sessionId:string,fn:()=>T)=>requests.run({sessionId},fn);
