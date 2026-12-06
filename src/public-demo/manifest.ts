import {keccak256,toHex,type Address} from 'viem';
import {ENS_NAMES} from '../ens/config';
import {PUBLIC_SETUP as S} from '../setup/public-config';
import {SWAP} from '../swap/live';
export async function readManifest(endpoint:string,supplier:Address,fetchManifest:typeof fetch=fetch){
 const u=new URL(endpoint);
 // Only fetch HTTPS from this deployment's own origin, where the published manifest resides.
 if(u.protocol!=='https:'||u.username||u.password||u.origin!=='https://caelivren-supplier.pages.dev')throw Error('ENS endpoint is outside the verified public demonstration origin.');
 const response=await fetchManifest(u.href,{credentials:'omit',redirect:'error',signal:AbortSignal.timeout(5000),cache:'no-store'});
 if(!response.ok||!response.headers.get('content-type')?.includes('application/json'))throw Error('Supplier manifest unavailable.');
 if(Number(response.headers.get('content-length'))>65536||!response.body)throw Error('Supplier manifest exceeds the size limit.');
 const reader=response.body.getReader();const chunks:Uint8Array[]=[];let size=0;
 try{for(;;){const part=await reader.read();if(part.done)break;size+=part.value.byteLength;if(size>65536){await reader.cancel();throw Error('Supplier manifest exceeds the size limit.');}chunks.push(part.value);}}
 finally{reader.releaseLock();}
 const body=new Uint8Array(size);let offset=0;for(const chunk of chunks){body.set(chunk,offset);offset+=chunk.byteLength;}
 const m=JSON.parse(new TextDecoder().decode(body)) as {schema?:string;name?:string;supplier?:string;chainId?:number;acceptedOutputTokens?:string[];acceptedFeeTiers?:number[]};
 if(m.schema!=='caelivren.supplier-manifest.v1'||m.name!==ENS_NAMES[1].name||m.supplier?.toLowerCase()!==supplier.toLowerCase()||m.chainId!==11155111||!Array.isArray(m.acceptedOutputTokens)||m.acceptedOutputTokens.length<1||m.acceptedOutputTokens.length>8||!m.acceptedOutputTokens.every(t=>typeof t==='string'&&/^0x[0-9a-f]{40}$/i.test(t))||!m.acceptedOutputTokens.some(t=>t.toLowerCase()===S.tokenOut.toLowerCase())||!Array.isArray(m.acceptedFeeTiers)||m.acceptedFeeTiers.length<1||m.acceptedFeeTiers.length>4||!m.acceptedFeeTiers.every(f=>[100,500,3000,10000].includes(f)))throw Error('Supplier manifest identity or terms mismatch.');
 return {fees:SWAP.fees.filter(f=>m.acceptedFeeTiers!.includes(f)),digest:keccak256(toHex(body))};
}
