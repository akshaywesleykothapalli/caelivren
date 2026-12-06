import WalletSession from '@/src/components/WalletSession';
import IntentLifecycle from '@/src/components/IntentLifecycle';
export const dynamic='force-dynamic';
export default async function Page({params}:{params:Promise<{intentId:string}>}){const {intentId}=await params;return <><WalletSession/><IntentLifecycle intentId={intentId}/></>;}
