import {it,expect} from 'vitest';
import {nextOnboardingStep} from '../src/protocol/onboarding';
const rows=(target:boolean,granted:boolean)=>['Enroll policy','Register','Approve','Settle','Cancel'].map(label=>({label,exactTarget:target,targets:target?['target']:[],owner:granted?[8]:[],broadcaster:granted?[64]:[]}));
it('requires exact ordered live setup, enrollment, and revocation',()=>{
 expect(nextOnboardingStep(false,rows(false,false),true,true)).toBe('guard');
 expect(nextOnboardingStep(false,rows(true,false),true,true)).toBe('role');
 expect(nextOnboardingStep(false,rows(true,true),true,true)).toBe('enroll');
 expect(nextOnboardingStep(true,rows(true,true),true,true)).toBe('revoke');
 const r=rows(true,true);r[0].owner=[];r[0].broadcaster=[];
 expect(nextOnboardingStep(true,r,true,true)).toBe('ready');
 expect(nextOnboardingStep(false,r,true,true)).toBe('blocked');
 expect(nextOnboardingStep(true,r,false,true)).toBe('blocked');
});
