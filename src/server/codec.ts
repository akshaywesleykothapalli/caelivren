/** Wire/storage codec: uint values are decimal strings (docs/07); revived to bigint by field name. */
const BIG=new Set(['amountIn','minAmountOut','sqrtPriceLimitX96','quoteBlock','deadline','quotedAmountOut','blockNumber','validUntil','absoluteMaxInput','minAmount','version','maxInput','invoiceMinimum','policyVersion','oldValue','newValue','nonce','validAfter','estimatedGas']);
export function toWire(v:unknown):unknown{return JSON.parse(JSON.stringify(v,(_k,x)=>typeof x==='bigint'?x.toString():x));}
export function fromWire<T>(v:unknown):T{
 const walk=(x:unknown,key?:string):unknown=>{
  if(Array.isArray(x))return x.map(i=>walk(i,key));
  if(x&&typeof x==='object')return Object.fromEntries(Object.entries(x).map(([k,val])=>[k,walk(val,k)]));
  if(key&&BIG.has(key)&&(typeof x==='string'||typeof x==='number')){if(typeof x==='string'&&!/^\d+$/.test(x))throw new Error(`${key} must be a decimal string`);return BigInt(x);}
  return x;};
 return walk(v) as T;
}
export const stringify=(v:unknown)=>JSON.stringify(toWire(v));
