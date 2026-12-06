import Landing from '@/src/components/Landing';
import Dashboard from '@/src/components/Dashboard';
import type {LiveSection} from '@/src/components/LiveOverview';
import {isAddress,getAddress} from 'viem';
import { fixtureView } from '@/src/protocol/view';
export const dynamic='force-dynamic';
export default async function Page({searchParams}:{searchParams:Promise<{workspace?:string;treasury?:string;section?:string}>}){
 const params=await searchParams;
 if(!params.workspace&&!params.treasury&&!params.section)return <Landing/>;
 return <Dashboard initial={fixtureView()} initialMode={params.workspace==='fixture'?'fixture':'live'} initialSection={['overview','payments','business','suppliers','governance','integrations'].includes(params.section??'')?params.section as LiveSection:'overview'} initialTreasury={params.treasury&&isAddress(params.treasury)?getAddress(params.treasury):undefined}/>;
}
