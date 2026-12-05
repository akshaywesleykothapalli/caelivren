# Wallet and live setup

The local demo and fork tests need no user wallet. Public Ethereum Sepolia deployment needs a wallet controlled by the user and test ETH.

1. Use a separate user-controlled test wallet for Caelivren. The user has explicitly prohibited using their real ETH or requesting spending approvals from their existing wallet. Open http://127.0.0.1:3010 in that test wallet browser. Connecting requests the public address; it does not authorize a transaction.
2. Compare the full owner address with the public [redacted prior ENS identity] result in PROGRESS.md. Name resolution does not prove ownership. Use the wallet's Ethereum Sepolia network (chain 11155111); Whitechain Sepolia funds do not transfer automatically.
3. If no suitable wallet exists, create one within the user's chosen wallet application. Keep its recovery phrase under the user's control. The agent must not generate, see, receive or store the user's phrase/private key. Obtain test ETH through a source supported by that wallet/network; never buy mainnet funds for this test.
4. Select distinct owner, broadcaster and recovery addresses. The local integration has verified the separately signed meta approval path; direct approval has a one-day minimum. The wallet reviews every public account-creation transaction.
5. Account creation alone does not finish the integration. Configure role/schema/target permissions with the owner, register policy/intent and limited input-token allowance, then revoke bootstrap permissions. Follow the tested local sequence in scripts/fork-settlement.ts and inspect inner transaction outcomes as well as outer receipts.

No public deployment should be described as completed until its actual receipts, addresses, policy versions, plan/delta hashes and balance changes are recorded. No private key belongs in a server variable, source file, browser local storage or chat.

## Guided MetaMask setup (official instructions checked 5 December 2026)

Open the account selector, choose **Add account or hardware wallet**, then **+ Ethereum account** under **Create new account**. Name it **Caelivren Test** and select it. This creates another account under the wallet's selected recovery phrase; it does not create an isolated recovery phrase. Keep the existing phrase private and do not export/import keys into this project. [MetaMask account instructions](https://support.metamask.com/configure/accounts/how-to-add-accounts-in-your-wallet/).

In MetaMask's **Networks** menu enable **Show test networks** and select **Sepolia** (Ethereum Sepolia, chain 11155111). Keep testnet fiat conversion off. [MetaMask test-network instructions](https://support.metamask.com/configure/networks/how-to-view-testnets-in-metamask/).

Copy only the new account's public Ethereum address for the read-only balance check. Do not transfer any real ETH, use a bridge or buy test tokens. Later setup also needs different test-only broadcaster and recovery addresses; the factory will not accept duplicated role addresses.

The [official MetaMask faucet guide](https://support.metamask.com/develop/blockchain-networks/testnets/using-the-testnet-faucet/) links to the Sepolia faucet. Its documented flow requires a connected account associated with a MetaMask Developer Dashboard account and allows a separate recipient address. Availability and login requirements must be checked when requesting. No request has been made on behalf of the user. If a faucet requires real funds or payment, stop and select a free alternative rather than funding mainnet.

## Implemented wallet boundary

The known existing real-funds address is blocked in all three account-creation roles, both server-side and before any wallet transaction request. Other networks, zero-value/role/factory/calldata mismatches and account changes during preparation fail closed. Only an explicit creation-button action can reach the wallet confirmation prompt. The wallet request includes chainId 11155111; no automatic network switch, private key import or real ETH transfer exists in this setup flow. This is an application safeguard, not a wallet-wide restriction on other sites.
