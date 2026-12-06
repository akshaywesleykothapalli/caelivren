import {describe,it,expect} from 'vitest';
import {parseBounds,DEFAULT_BOUNDS} from '../src/protocol/payment-bounds';
describe('configurable product payment bounds',()=>{
 const amount=150_000_000_000_000n;
 it('converts exact decimal configuration and permits narrower bounds',()=>expect(parseBounds({cap:'0.00016',floor:'6.25',durationMinutes:'45',fees:[3000]},amount)).toEqual({cap:160_000_000_000_000n,floor:6250000n,ttl:2700n,fees:[3000]}));
 it('rejects expanded budgets, inadequate amount/floor/expiry and unsupported routes',()=>{for(const v of [{cap:'0.00021'},{cap:'0.00014'},{floor:'5.99'},{durationMinutes:'20'},{durationMinutes:'181'},{fees:[]},{fees:[10000]},{fees:[500,500]}])expect(()=>parseBounds({...DEFAULT_BOUNDS,...v},amount)).toThrow();});
});
