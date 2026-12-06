import Dashboard from '@/src/components/Dashboard';
import { fixtureView } from '@/src/protocol/view';
export const dynamic='force-dynamic';
export default async function Page({searchParams}:{searchParams:Promise<{workspace?:string}>}){
 const params=await searchParams;
 return <Dashboard initial={fixtureView()} initialMode={params.workspace==='live'?'live':'fixture'}/>;
}
