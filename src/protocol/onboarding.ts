/** A new treasury progresses only from independently verified live state. Mixed grants stop for review. */
export type OnboardingRow={label:string;exactTarget:boolean;owner:number[];broadcaster:number[];targets:readonly string[]};
export function nextOnboardingStep(enrolled:boolean,rows:OnboardingRow[],ownerRole:boolean,broadcasterRole:boolean):'guard'|'role'|'enroll'|'revoke'|'ready'|'blocked'{
 if(!ownerRole||!broadcasterRole||rows.length!==5)return 'blocked';
 const grant=(r:OnboardingRow)=>r.owner.length===1&&r.owner[0]===8&&r.broadcaster.length===1&&r.broadcaster[0]===64;
 const empty=(r:OnboardingRow)=>!r.owner.length&&!r.broadcaster.length;
 if(rows.every(r=>r.exactTarget&&grant(r)))return enrolled?'revoke':'enroll';
 if(enrolled)return rows.every(r=>r.exactTarget&&(r.label==='Enroll policy'?empty(r):grant(r)))?'ready':'blocked';
 if(rows.every(r=>!r.targets.length&&empty(r)))return 'guard';
 if(rows.every(r=>r.exactTarget&&empty(r)))return 'role';
 return 'blocked';
}
