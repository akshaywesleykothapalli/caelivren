/** Bounded economic search over exact base-unit samples. Not a global route optimizer. */
export function sampleInputs(min:bigint,max:bigint,count=5){
 if(min<=0n||max<min||max>200_000_000_000_000n||!Number.isInteger(count)||count<2||count>5)throw Error('Invalid search bounds');
 return [...new Set(Array.from({length:count},(_,i)=>min+(max-min)*BigInt(i)/BigInt(count-1)))];
}
