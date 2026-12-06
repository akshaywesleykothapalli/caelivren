/** Run the HTTP service and read-only recovery worker together on one persistent volume. */
import {spawn,spawnSync} from 'node:child_process';
import {resolve} from 'node:path';

const preflight=spawnSync(process.execPath,[resolve('node_modules/tsx/dist/cli.mjs'),'scripts/release-preflight.ts'],{stdio:'inherit'});
if(preflight.status!==0)process.exit(preflight.status??1);

const worker=spawn(process.execPath,[resolve('node_modules/tsx/dist/cli.mjs'),'scripts/reconcile.ts'],{stdio:'inherit'});
const web=spawn(process.execPath,[resolve('node_modules/next/dist/bin/next'),'start','--hostname',process.env.CAELIVREN_BIND_HOST??'0.0.0.0','--port',process.env.PORT??'3000'],{stdio:'inherit'});
const children=[worker,web];
let stopping=false;
function stop(code){
 if(stopping)return;
 stopping=true;process.exitCode=code;
 for(const child of children)if(child.exitCode===null)child.kill('SIGTERM');
 const deadline=setTimeout(()=>{for(const child of children)if(child.exitCode===null)child.kill('SIGKILL');},10000);
 deadline.unref();
}
for(const child of children){
 child.on('error',()=>stop(1));
 child.on('exit',()=>stop(1));
}
process.on('SIGINT',()=>stop(0));
process.on('SIGTERM',()=>stop(0));
