/** Fixed-network read-only browser transport; never exposes a wallet client or signing API. */
import {createPublicClient,fallback,http,type PublicClient} from 'viem';
import {sepolia} from 'viem/chains';
export function publicSepolia():PublicClient{
 return createPublicClient({chain:sepolia,ccipRead:false,transport:fallback([http('https://ethereum-sepolia-rpc.publicnode.com',{timeout:12000,retryCount:0}),http('https://sepolia.gateway.tenderly.co',{timeout:12000,retryCount:0})],{retryCount:0})}) as PublicClient;
}
