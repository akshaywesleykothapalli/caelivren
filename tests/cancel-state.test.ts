import {describe,it,expect,vi,beforeEach} from 'vitest';
const reads=vi.hoisted(()=>({getSupportedFunctions:vi.fn(),getActiveRolePermissions:vi.fn(),getFunctionWhitelistTargets:vi.fn()}));
vi.mock('@bloxchain/sdk',async importOriginal=>({...await importOriginal<typeof import('@bloxchain/sdk')>(),GuardController:class{getSupportedFunctions=reads.getSupportedFunctions;getActiveRolePermissions=reads.getActiveRolePermissions;getFunctionWhitelistTargets=reads.getFunctionWhitelistTargets;}}));
import {readCancelState,assertCancelStep} from '../src/setup/cancel-state';
import type {Address,PublicClient} from 'viem';
const a='0x1111111111111111111111111111111111111111' as Address,selector='0xd55f960d';
const read=()=>readCancelState({} as PublicClient,a,a,a,selector);
beforeEach(()=>{vi.resetAllMocks();reads.getSupportedFunctions.mockResolvedValue([selector]);reads.getActiveRolePermissions.mockResolvedValue([]);reads.getFunctionWhitelistTargets.mockResolvedValue([a]);});
describe('cancellation resume from chain state',()=>{
 it('recognizes completed 7a with no role grants or browser transaction record',async()=>{const s=await read();expect(s).toEqual({registered:true,executorOnly:true,owner:false,broadcaster:false});expect(()=>assertCancelStep(s,'cancelGuard')).toThrow('Do not repeat 7a');expect(()=>assertCancelStep(s,'cancelRole')).not.toThrow();expect(()=>assertCancelStep(s,'cancel')).toThrow();});
 it('fails closed when the whitelist contains another target',async()=>{reads.getFunctionWhitelistTargets.mockResolvedValue([a,'0x2222222222222222222222222222222222222222']);const s=await read();expect(()=>assertCancelStep(s,'cancelRole')).toThrow('executor-only');});
 it('does not mistake a permission entry with the wrong action for authority',async()=>{reads.getActiveRolePermissions.mockResolvedValue([{functionSelector:selector,grantedActionsBitmap:1}]);const s=await read();expect(s.owner).toBe(false);expect(s.broadcaster).toBe(false);});
 it('requires exact scoped actions and refuses repeating 7b',async()=>{reads.getActiveRolePermissions.mockResolvedValueOnce([{functionSelector:selector,grantedActionsBitmap:8n}]).mockResolvedValueOnce([{functionSelector:selector,grantedActionsBitmap:64n}]);const s=await read();expect(()=>assertCancelStep(s,'cancel')).not.toThrow();expect(()=>assertCancelStep(s,'cancelRole')).toThrow('Do not repeat 7b');});
 it('propagates RPC failures instead of enabling setup',async()=>{reads.getSupportedFunctions.mockRejectedValue(new Error('offline'));await expect(read()).rejects.toThrow('offline');});
 it('allows 7a only when the function is absent',async()=>{reads.getSupportedFunctions.mockResolvedValue([]);const s=await read();expect(s.registered).toBe(false);expect(reads.getFunctionWhitelistTargets).not.toHaveBeenCalled();expect(()=>assertCancelStep(s,'cancelGuard')).not.toThrow();expect(()=>assertCancelStep(s,'cancelRole')).toThrow();});
});
