import {it,expect,vi,afterEach} from 'vitest';
import {generatePrivateKey,privateKeyToAccount} from 'viem/accounts';
import type {Address} from 'viem';
const account='0x0000000000000000000000000000000000000010' as Address,owner='0x0000000000000000000000000000000000000011' as Address,other='0x0000000000000000000000000000000000000012' as Address;
const scope=vi.hoisted(()=>({value:{} as Record<string,unknown>}));
vi.mock('../src/server/treasury-config',()=>({inspectTreasury:async()=>scope.value}));
vi.mock('../src/server/context',()=>({ctx:()=>({}),rpc:(fn:()=>unknown)=>fn(),CHAIN_ID:11155111}));
vi.mock('../src/server/intents',()=>({getIntent:vi.fn()}));
import {resetDbForTests} from '../src/server/db';
import {relayStatus,relaySignedPayment} from '../src/server/relay';
afterEach(()=>vi.unstubAllEnvs());
it('is disabled by default and refuses all writes before reading a signer',async()=>{
 vi.stubEnv('CAELIVREN_RELAY_ENABLED','0');expect((await relayStatus(owner,account)).enabled).toBe(false);
 await expect(relaySignedPayment(owner,{account},'test')).rejects.toThrow('not configured');
});
it('requires a designated dedicated relay account and current owner',async()=>{
 resetDbForTests();const key=generatePrivateKey(),signer=privateKeyToAccount(key);vi.stubEnv('CAELIVREN_RELAY_ENABLED','1');vi.stubEnv('CAELIVREN_RELAY_PRIVATE_KEY',key);vi.stubEnv('CAELIVREN_RELAY_ACCOUNT',account);
 scope.value={account,owner,broadcaster:other};expect((await relayStatus(owner,account)).enabled).toBe(false);
 scope.value={account,owner,broadcaster:signer.address};expect((await relayStatus(owner,account)).enabled).toBe(true);
 await expect(relayStatus(other,account)).rejects.toThrow('current owner');await expect(relaySignedPayment(other,{account,calldata:'0x1234'},'test')).rejects.toThrow('current owner');
 await expect(relaySignedPayment(owner,{account,calldata:'0x1234'},'test')).rejects.toThrow('exact governed execution');
 await expect(relayStatus(owner,other)).rejects.toThrow('not configured');
});
