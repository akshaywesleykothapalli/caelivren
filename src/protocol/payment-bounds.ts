/** User-adjustable demo bounds, strictly inside the already-authorized Sepolia product envelope. */
import {parseEther,parseUnits} from 'viem';
export type BoundsInput={cap:string;floor:string;durationMinutes:string;fees:number[]};
export const DEFAULT_BOUNDS:BoundsInput={cap:'0.0002',floor:'6',durationMinutes:'180',fees:[500,3000]};
export function parseBounds(v:BoundsInput,amountIn:bigint){
 if(!/^0\.\d{1,18}$/.test(v.cap)||!/^\d{1,6}(?:\.\d{1,6})?$/.test(v.floor)||!/^\d{2,3}$/.test(v.durationMinutes)||!Array.isArray(v.fees))throw Error('Invalid payment bounds.');
 const cap=parseEther(v.cap),floor=parseUnits(v.floor,6),minutes=Number(v.durationMinutes);
 if(amountIn<=0n||cap<amountIn||cap>200_000_000_000_000n)throw Error('Cap must cover the reviewed input and remain at most 0.0002 WETH.');
 if(floor<6_000_000n||floor>100_000_000n)throw Error('Minimum output must be between 6 and 100 test USDC.');
 if(minutes<30||minutes>180)throw Error('Duration must be 30–180 minutes.');
 if(v.fees.length<1||v.fees.length>2||new Set(v.fees).size!==v.fees.length||v.fees.some(x=>x!==500&&x!==3000))throw Error('Select one or both supported V3 fee tiers.');
 return {cap,floor,ttl:BigInt(minutes)*60n,fees:[...v.fees].sort((a,b)=>a-b)};
}
