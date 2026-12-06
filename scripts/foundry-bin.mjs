import {existsSync} from 'node:fs';
import {resolve} from 'node:path';
/** Resolve the pinned native package directly: npm 10 can omit the top-level .bin link.
 * @param {'anvil'|'forge'|'cast'} tool */
export function foundryBinary(tool){
 const arch=process.arch==='x64'?'amd64':process.arch;
 const native=resolve(`node_modules/@foundry-rs/${tool}-${process.platform}-${arch}/bin/${tool}${process.platform==='win32'?'.exe':''}`);
 if(existsSync(native))return native;
 const shim=resolve(`node_modules/.bin/${tool}`);
 if(existsSync(shim))return shim;
 throw new Error(`Pinned ${tool} binary is unavailable for this platform. Run npm ci with optional dependencies enabled.`);
}
