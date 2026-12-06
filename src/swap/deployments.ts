import {getAddress} from 'viem';

/** Pinned official Uniswap v3 Sepolia deployments, shared by server and public demo. */
export const uniswap={
 factory:getAddress('0x0227628f3f023bb0b980b67d528571c95c6dac1c'),
 quoter:getAddress('0xed1f6473345f45b75f8179591dd5ba1888cf2fb3'),
 router:getAddress('0x3bfa4769fb09eefc5a80d6e87c3b9c650f7ae48e'),
 positionManager:getAddress('0x1238536071e1c677a632429e3655c799b22cda52')
};
