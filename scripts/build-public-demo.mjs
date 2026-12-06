/** Bundle public read-only demo and unchanged supplier JSON for Cloudflare Pages Direct Upload. */
import {build} from 'esbuild';
import {mkdirSync,readFileSync,copyFileSync} from 'node:fs';
import {resolve,join} from 'node:path';
import {spawnSync} from 'node:child_process';
const read=name=>JSON.parse(readFileSync(name,'utf8'));
const setup=read('evidence/governed-setup.json'),swap=read('evidence/governed-swap.json'),cancel=read('evidence/F4-cancel-live.json');
const config={executor:setup.steps.executor.address,registry:setup.steps.registry.address,settledIntent:swap.intentId,settledTx:swap.steps.settle.transactions[0].hash,cancelledIntent:cancel.steps.cancelIntent2.intentId,cancelledTx:cancel.steps.cancelIntent2.transactionHash,rejectedTx:setup.steps.enroll6b.transactionHash};
const out=resolve('.tooling/public-demo');mkdirSync(out,{recursive:true});
await build({entryPoints:['src/public-demo/main.ts'],outfile:join(out,'app.js'),bundle:true,minify:true,platform:'browser',format:'esm',target:'es2022',define:{__DEMO_CONFIG__:JSON.stringify(config)}});
await build({entryPoints:['src/public-demo/worker.ts'],outfile:join(out,'_worker.js'),bundle:true,minify:true,platform:'browser',format:'esm',target:'es2022',define:{__DEMO_CONFIG__:JSON.stringify(config)}});
for(const f of ['index.html','styles.css'])copyFileSync('src/public-demo/'+f,join(out,f));copyFileSync('deliverables/supplier-manifest/manifest.json',join(out,'manifest.json'));
const archive=resolve('.tooling/public-demo.zip');const r=spawnSync('zip',['-j','-q',archive,...['index.html','styles.css','app.js','manifest.json','_worker.js'].map(n=>join(out,n))],{stdio:'inherit'});if(r.status!==0)throw Error('Zip creation failed.');
console.log(archive);
