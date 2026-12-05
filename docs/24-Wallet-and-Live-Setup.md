# Wallet and live setup

The local demo and fork tests need no user wallet. Public Ethereum Sepolia deployment needs a wallet controlled by the user and test ETH.

1. Use a separate user-controlled test wallet for Caelivren. The user has explicitly prohibited using their real ETH or requesting spending approvals from their existing wallet. Open http://127.0.0.1:3010 in that test wallet browser. Connecting requests the public address; it does not authorize a transaction.
2. Compare the full owner address with the public [redacted prior ENS identity] result in PROGRESS.md. Name resolution does not prove ownership. Use the wallet's Ethereum Sepolia network (chain 11155111); Whitechain Sepolia funds do not transfer automatically.
3. If no suitable wallet exists, create one within the user's chosen wallet application. Keep its recovery phrase under the user's control. The agent must not generate, see, receive or store the user's phrase/private key. Obtain test ETH through a source supported by that wallet/network; never buy mainnet funds for this test.
4. Select distinct owner, broadcaster and recovery addresses. The local integration has verified the separately signed meta approval path; direct approval has a one-day minimum. The wallet reviews every public account-creation transaction.
5. Account creation alone does not finish the integration. Configure role/schema/target permissions with the owner, register policy/intent and limited input-token allowance, then revoke bootstrap permissions. Follow the tested local sequence in scripts/fork-settlement.ts and inspect inner transaction outcomes as well as outer receipts.

No public deployment should be described as completed until its actual receipts, addresses, policy versions, plan/delta hashes and balance changes are recorded. No private key belongs in a server variable, source file, browser local storage or chat.
