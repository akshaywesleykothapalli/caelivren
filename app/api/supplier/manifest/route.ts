import {NextResponse} from 'next/server';
import {ENS_NAMES} from '@/src/ens/config';
import {PUBLIC_SETUP} from '@/src/setup/public-config';
export const dynamic='force-dynamic';
// Supplier discovery manifest named by the caelivren-supplier.eth endpoint record. Bounded public hints only:
// accepted terms here are NOT authority — the enrolled on-chain policy (PolicyRegistry) is authoritative.
export function GET(){
 const s=ENS_NAMES[1];
 return NextResponse.json({schema:'caelivren.supplier-manifest.v1',name:s.name,supplier:s.addr,chainId:11155111,acceptedOutputTokens:[PUBLIC_SETUP.tokenOut],acceptedFeeTiers:[500,3000],note:'Discovery hint only; settlement is bounded by the enrolled on-chain policy.'},{headers:{'cache-control':'no-store'}});
}
