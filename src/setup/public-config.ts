/** Public Sepolia setup addresses (no secrets). Verified evidence: evidence/account-creation.json, evidence/policy-signers.json. */
import type {Address} from 'viem';
export const PUBLIC_SETUP={
 account:'0xd23036Ce512D177D03268aea8d35e1202B98494b',
 owner:'0x6A1eF9a9BEd3416FcECB75e0F7E6C210B2Ab493f',
 broadcaster:'0x6E99Df9334aeA3988403Ee53abB2327741652dE6',
 recovery:'0x1Aa33f84062d115c710bF9423fe82EbC43328752',
 signers:['0x5456b67FB48489665A82Dc6eC18ae7d94F552eD3','0x5988851532b4f80751A94E39C7B48814e7bC25B2','0x38Db7522Ab25f11f1529D781602fA5D26fbC38Ed'],
 tokenIn:'0xfFf9976782d46CC05630D1f6eBAb18b2324d6B14', // Sepolia WETH
 tokenOut:'0x1c7D4B196Cb0C7B01d743Fbc6116a902379C7238', // Sepolia USDC
 broadcasterFundingWei:10_000_000_000_000_000n, // 0.01 test ETH, owner → broadcaster (plan step 3)
} as const satisfies {account:Address;owner:Address;broadcaster:Address;recovery:Address;signers:readonly [Address,Address,Address];tokenIn:Address;tokenOut:Address;broadcasterFundingWei:bigint};
