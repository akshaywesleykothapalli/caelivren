import WalletSession from '@/src/components/WalletSession';
import ConsentReview from '@/src/components/ConsentReview';
export const dynamic='force-dynamic';
export default async function Page({params}:{params:Promise<{planHash:string}>}){const {planHash}=await params;return <><WalletSession/><ConsentReview planHash={planHash}/></>;}
