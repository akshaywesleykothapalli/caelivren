import {describe,it,expect} from 'vitest';
import {validateSupplierName} from '../src/server/suppliers';
describe('supplier discovery names',()=>{
 it('accepts normalized ENS names',()=>expect(validateSupplierName('caelivren-supplier.eth')).toBe('caelivren-supplier.eth'));
 it('refuses URLs, malformed names and non-normalized inputs',()=>{for(const value of ['https://evil.eth','CAELIVREN.eth','x..eth','foo.com','x.eth/','x.eth\n',null])expect(()=>validateSupplierName(value)).toThrow();});
});
