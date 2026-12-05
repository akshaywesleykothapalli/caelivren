/** ENSv2 Sepolia configuration (public). Sources: docs.ens.domains/learn/deployments and the official Sepolia ENS app's contract config, read 2026-12-05. Evidence: evidence/P2-ens-plan.md. */
import type {Address} from 'viem';
import {PUBLIC_SETUP} from '../setup/public-config';
export const ENS_SEPOLIA={
 ethRegistrar:'0xf633e7FC17e2bbE0D0965D18ec1821dcB754a3d3',
 ethRegistry:'0xD4eBcbBdF463C9c45784603Db0dDD499BC44A8B4',
 universalResolverProxy:'0xeEeEEEeE14D718C2B47D9923Deab1335E144EeEe',
 // Registrar payment token used by the official Sepolia ENS app; permissionless mint(address,uint256); no real value.
 mockUsdc:'0x240b0316Df57887DBBE58b586508b19e633a14aa',
} as const satisfies Record<string,Address>;
export const ENDPOINT_KEY='com.caelivren.endpoint';
/** Both names are registered and owned by the Caelivren Test owner (user decision 2026-12-05); a demo arrangement, not independent supplier identity. */
export const ENS_NAMES=[
 {name:'caelivren-treasury.eth',role:'Treasury (governed account)',addr:PUBLIC_SETUP.account,endpoint:null},
 {name:'caelivren-supplier.eth',role:'Supplier',addr:PUBLIC_SETUP.signers[1],endpoint:'http://127.0.0.1:3010/api/supplier/manifest'},
] as const;
export const MINT_USDC_UNITS=20_000_000n; // 20 MockUSDC (6 decimals): two 1-year names at 8.000021 each plus margin
