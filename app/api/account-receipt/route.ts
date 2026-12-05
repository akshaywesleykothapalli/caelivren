import {NextRequest,NextResponse} from 'next/server';
import {BasicFactory} from '@bloxchain/sdk';
import {sepolia} from 'viem/chains';
import {officialNetwork,sepoliaClient} from '@/src/adapters/bloxchain';
import type {Hex} from 'viem';
export const dynamic='force-dynamic';
export async function GET(req:NextRequest){const hash=req.nextUrl.searchParams.get('hash');if(!hash||!/^0x[0-9a-fA-F]{64}$/.test(hash))return NextResponse.json({error:'Invalid transaction hash.'},{status:400});try{const client=sepoliaClient();const receipt=await client.getTransactionReceipt({hash:hash as Hex});if(receipt.status==='reverted')return NextResponse.json({status:'reverted',transactionHash:hash});const {mint,gas}=officialNetwork();// Smart-account wallets (e.g. EIP-7702) may wrap the call, so require an official factory log rather than a direct `to`.
if(!receipt.logs.some(l=>l.address.toLowerCase()===mint.factory.toLowerCase()))return NextResponse.json({status:'unrecognized',error:'Transaction did not create an account through the official factory.'},{status:422});const factory=new BasicFactory(client,undefined,mint.factory,sepolia,gas);const account=factory.cloneAddressFromReceipt(receipt);return NextResponse.json({status:account?'confirmed':'unrecognized',transactionHash:hash,account,blockNumber:receipt.blockNumber.toString()});}catch{return NextResponse.json({status:'pending',transactionHash:hash});}}
