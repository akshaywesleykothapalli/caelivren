import {describe,it,expect} from 'vitest';
import {parseAgentRequest,validateRecommendation,modelChoices} from '../src/public-demo/agent';
import type {EvaluatedCandidate} from '../src/protocol/types';
const choices=[{id:'a',fee:500,quotedOutputUnits:'7000000',minimumOutputUnits:'6930000',authorityCount:2,exceptions:[]},{id:'b',fee:3000,quotedOutputUnits:'6900000',minimumOutputUnits:'6831000',authorityCount:1,exceptions:[]}];
const response=(id:string)=>JSON.stringify({id,reason:'Advisory only'});
describe('bounded AI planning',()=>{
 it('accepts only strict bounded request shape',()=>{expect(parseAgentRequest({amount:'0.00015',goal:'highest-output'})).toEqual({amount:'0.00015',goal:'highest-output'});for(const v of [{amount:'1e-4',goal:'highest-output'},{amount:'0.00015',goal:'execute'},{amount:'0.00015',goal:'highest-output',url:'https://example.com'},null])expect(()=>parseAgentRequest(v)).toThrow();});
 it('accepts objective-consistent eligible IDs and JSON fences',()=>{expect(validateRecommendation(response('a'),choices,'highest-output').id).toBe('a');expect(validateRecommendation('```json\n'+response('b')+'\n```',choices,'fewest-authorities').id).toBe('b');});
 it('rejects invented or objective-inconsistent models',()=>{expect(()=>validateRecommendation(response('c'),choices,'highest-output')).toThrow();expect(()=>validateRecommendation(response('b'),choices,'highest-output')).toThrow();expect(()=>validateRecommendation(response('a'),choices,'fewest-authorities')).toThrow();});
 it('rejects malformed, oversized and authority-bearing outputs',()=>{for(const v of ['not JSON',JSON.stringify({id:'b',reason:'x',signature:'0x123'}),JSON.stringify({id:'b',reason:'x'.repeat(401)}),null])expect(()=>validateRecommendation(v,choices,'fewest-authorities')).toThrow();});
 it('excludes dominated and hard-rejected plans before inference',()=>{const base={id:'b',plan:{fee:3000,minAmountOut:6831000n},quote:{quotedAmountOut:6900000n},required:[],hardRejections:[],paretoStatus:'NONDOMINATED'};const candidates=[base,{...base,id:'a',paretoStatus:'DOMINATED'},{...base,id:'c',hardRejections:['cap']} ] as unknown as EvaluatedCandidate[];expect(modelChoices(candidates).map(c=>c.id)).toEqual(['b']);});
});
