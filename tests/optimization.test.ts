import {describe,it,expect} from 'vitest';
import {sampleInputs} from '../src/protocol/optimization';
describe('bounded optimizer sampling',()=>{it('samples exact integer units including bounds',()=>expect(sampleInputs(100n,200n)).toEqual([100n,125n,150n,175n,200n]));it('deduplicates small ranges and rejects oversized search',()=>{expect(sampleInputs(1n,2n)).toEqual([1n,2n]);expect(()=>sampleInputs(1n,200_000_000_000_001n)).toThrow();expect(()=>sampleInputs(1n,2n,6)).toThrow();});});
