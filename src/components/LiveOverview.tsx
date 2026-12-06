'use client';
export type LiveSection='overview'|'payments'|'business'|'suppliers'|'governance'|'integrations';
export const liveSections:{id:LiveSection;title:string;icon:string;description:string;anchor:string}[]=[
 {id:'overview',title:'Overview',icon:'◫',description:'Your governed payment workspace',anchor:'live-overview'},
 {id:'payments',title:'Payments',icon:'↗',description:'Review, authorize and settle a payment',anchor:'live-settlement'},
 {id:'business',title:'Invoices & schedules',icon:'▤',description:'Manage invoices, due reviews and reconciliation',anchor:'live-business'},
 {id:'suppliers',title:'Suppliers & ENS',icon:'◎',description:'Discover and verify counterparty identities',anchor:'live-identity'},
 {id:'governance',title:'Treasuries & policies',icon:'◇',description:'Manage independent authorities and account permissions',anchor:'live-governance'},
 {id:'integrations',title:'Integration checks',icon:'⌁',description:'Verify deployments and create test accounts',anchor:'live-infrastructure'},
];
export function sectionForHash(hash:string){return liveSections.find(s=>'#'+s.anchor===hash)?.id;}
export function LiveOverview({gateCount,total,block,navigate}:{gateCount:number|null;total:number;block?:string|null;navigate:(s:LiveSection)=>void}){
 const cards=[
  {id:'payments' as const,title:'Create a payment',description:'Start with a supplier and a payment amount. Review one precise on-chain plan.',icon:'↗',label:'Open payments'},
  {id:'business' as const,title:'Manage invoices',description:'Record invoices, schedule recurring reviews and reconcile actual settlement receipts.',icon:'▤',label:'Open business'},
  {id:'suppliers' as const,title:'Discover a supplier',description:'Resolve ENS identities and validate the supplier’s live capabilities before paying.',icon:'◎',label:'Find suppliers'},
  {id:'governance' as const,title:'Manage treasury',description:'Inspect governed accounts, independent policy authorities and narrowly scoped permissions.',icon:'◇',label:'Treasury controls'}
 ];
 return <div className="overview-page">
  <section className="overview-hero"><div className="hero-content"><span className="hero-tag"><span className="hero-dot"/> GOVERNED PAYMENTS · SEPOLIA</span><h2>Payments that move.<br/>Authority that stays.</h2><p>Discover a supplier, compare verified routes, and authorize an exact payment without handing over unrestricted access to your treasury.</p><div className="hero-actions"><button className="button hero-primary" onClick={()=>navigate('payments')}>Create payment <span>↗</span></button><a className="button hero-secondary" href="https://caelivren-supplier.pages.dev/" target="_blank" rel="noreferrer">Explore AI agent ↗</a></div></div><div className="hero-visual" aria-hidden="true"><div className="orbit orbit-a"/><div className="orbit orbit-b"/><div className="orbit orbit-c"/><div className="hero-node node-ens">ENS<span>IDENTITY</span></div><div className="hero-node node-uni">Uniswap<span>ROUTING</span></div><div className="hero-node node-blox">Bloxchain<span>AUTHORITY</span></div><div className="hero-center"><svg viewBox="0 0 48 48" fill="none"><path d="m11 24 8 8 18-20M11 14h12" stroke="currentColor" strokeWidth="3.4" strokeLinecap="round" strokeLinejoin="round"/></svg></div></div></section>
  <div className="overview-metrics"><article><span>NETWORK</span><strong>Sepolia <i className="metric-dot"/></strong><small>Test assets only</small></article><article><span>LIVE INTEGRATION CHECKS</span><strong>{gateCount===null?'Checking…':gateCount+' / '+total}</strong><small>{block?'Verified at block '+block:'Independent on-chain reads'}</small></article><article><span>POLICY DOMAINS</span><strong>3 authorities</strong><small>Treasury · Supplier · Security</small></article><article><span>PAYMENT MODEL</span><strong>Exact consent</strong><small>Signed bounds, verified settlement</small></article></div>
  <div className="overview-section-heading"><div><h2>Workspace</h2><p>Choose what you want to do next.</p></div><span className="overview-section-label">WORKFLOWS</span></div>
  <div className="overview-cards">{cards.map(c=><article className="overview-card" key={c.id}><div className="overview-card-icon">{c.icon}</div><h3>{c.title}</h3><p>{c.description}</p><button className="text-button" onClick={()=>navigate(c.id)}>{c.label} <span>↗</span></button></article>)}</div>
  <section className="overview-process"><div className="overview-section-heading"><div><h2>From intent to settlement</h2><p>Autonomy for planning. Human control for authority.</p></div></div><div className="process-steps"><div><span>01</span><strong>Discover</strong><p>Verify the supplier’s ENS identity and accepted terms.</p></div><div><span>02</span><strong>Plan</strong><p>Compare real Uniswap quotes within immutable bounds.</p></div><div><span>03</span><strong>Authorize & settle</strong><p>Collect only required consent and confirm the governed execution.</p></div></div></section>
 </div>;
}
