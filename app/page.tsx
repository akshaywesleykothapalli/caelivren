import Dashboard from '@/src/components/Dashboard';
import { fixtureView } from '@/src/protocol/view';
export const dynamic='force-dynamic';
export default function Page(){return <Dashboard initial={fixtureView()}/>;}
