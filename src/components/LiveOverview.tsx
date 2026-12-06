'use client';
export type LiveSection='overview'|'payments'|'business'|'suppliers'|'governance'|'integrations';
export const liveSections:{id:LiveSection;title:string;icon:string;description:string;anchor:string}[]=[
 {id:'overview',title:'Overview',icon:'◫',description:'Your governed payment workspace',anchor:'live-overview'},
 {id:'payments',title:'Payments',icon:'▣',description:'Review, authorize and settle a payment',anchor:'live-settlement'},
 {id:'business',title:'Invoices & schedules',icon:'▤',description:'Manage invoices, due reviews and reconciliation',anchor:'live-business'},
 {id:'suppliers',title:'Suppliers & ENS',icon:'◎',description:'Discover and verify counterparty identities',anchor:'live-identity'},
 {id:'governance',title:'Treasuries & policies',icon:'◇',description:'Manage authorities and account permissions',anchor:'live-governance'},
 {id:'integrations',title:'Integration checks',icon:'⌁',description:'Verify deployments and configure test accounts',anchor:'live-infrastructure'},
];
export function sectionForHash(hash:string){return liveSections.find(s=>'#'+s.anchor===hash)?.id;}
export function LiveOverview({gateCount,total,block,navigate}:{gateCount:number|null;total:number;block?:string|null;navigate:(s:LiveSection)=>void}){
 const cards=[
  {id:'payments' as const,title:'Payments',description:'Create, review and settle a supplier payment.',icon:'▣',label:'Prepare payment'},
  {id:'business' as const,title:'Invoices & schedules',description:'Track invoices and prepare recurring payments.',icon:'▤',label:'Manage invoices'},
  {id:'suppliers' as const,title:'Suppliers',description:'Verify identities and discover service providers.',icon:'◎',label:'Find suppliers'},
  {id:'governance' as const,title:'Treasuries & policies',description:'Manage governed accounts and authorization rules.',icon:'◇',label:'Manage treasury'}
 ];
 return <div className="overview-page"><section className="workspace-welcome"><div><h2>Manage your payments</h2><p>Prepare a transfer or review the accounts and permissions that govern it.</p></div><button className="button primary" onClick={()=>navigate('payments')}>New payment</button></section><div className="overview-section-heading"><div><h2>Quick access</h2></div></div><div className="overview-cards">{cards.map(c=><article className="overview-card" key={c.id}><div className="overview-card-icon">{c.icon}</div><h3>{c.title}</h3><p>{c.description}</p><button className="button compact overview-card-action" onClick={()=>navigate(c.id)}>{c.label}</button></article>)}</div><section className="overview-status"><div><span className="status-dot"/><strong>Integration status</strong><p>{gateCount===null?'Checking Sepolia':gateCount+' of '+total+' checks verified'}{block?' at block '+block:''}. Test assets only.</p></div><button className="button compact" onClick={()=>navigate('integrations')}>View checks</button></section></div>
}
