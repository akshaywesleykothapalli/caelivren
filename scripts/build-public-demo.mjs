/** Bundle public read-only demo and unchanged supplier JSON for Cloudflare Pages Direct Upload. */
import {build} from 'esbuild';
import {mkdirSync,readFileSync,copyFileSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {resolve,join} from 'node:path';
import {spawnSync} from 'node:child_process';
const read=name=>JSON.parse(readFileSync(name,'utf8'));
const setup=read('evidence/governed-setup.json'),swap=read('evidence/governed-swap.json'),cancel=read('evidence/F4-cancel-live.json');
const config={executor:setup.steps.executor.address,registry:setup.steps.registry.address,settledIntent:swap.intentId,settledTx:swap.steps.settle.transactions[0].hash,cancelledIntent:cancel.steps.cancelIntent2.intentId,cancelledTx:cancel.steps.cancelIntent2.transactionHash,rejectedTx:setup.steps.enroll6b.transactionHash};
const out=resolve('.tooling/public-demo');mkdirSync(out,{recursive:true});
await build({entryPoints:['src/public-demo/main.ts'],outfile:join(out,'app.js'),bundle:true,minify:true,platform:'browser',format:'esm',target:'es2022',define:{__DEMO_CONFIG__:JSON.stringify(config)}});
await build({entryPoints:['src/public-demo/worker.ts'],outfile:join(out,'_worker.js'),bundle:true,minify:true,platform:'browser',format:'esm',target:'es2022',define:{__DEMO_CONFIG__:JSON.stringify(config)}});
copyFileSync('src/public-demo/styles.css',join(out,'styles.css'));
copyFileSync('public/images/river-bridge.png',join(out,'river-bridge.png'));
const revision=name=>createHash('sha256').update(readFileSync(join(out,name))).digest('hex').slice(0,12);
const html=readFileSync('src/public-demo/index.html','utf8').replace('./styles.css','./styles.css?v='+revision('styles.css')).replace('./app.js','./app.js?v='+revision('app.js'));writeFileSync(join(out,'index.html'),html);
copyFileSync('deliverables/supplier-manifest/manifest.json',join(out,'manifest.json'));
const archive=resolve('.tooling/public-demo.zip');const r=spawnSync('zip',['-j','-q',archive,...['index.html','styles.css','app.js','manifest.json','_worker.js','river-bridge.png'].map(n=>join(out,n))],{stdio:'inherit'});if(r.status!==0)throw Error('Zip creation failed.');
console.log(archive);
