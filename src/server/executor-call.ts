import {decodeFunctionData,getAddress,type Abi,type Address,type Hex} from 'viem';
import {ABIS} from '@bloxchain/sdk';
import {ApiError} from './errors';
/** Decodes an executor call sent directly or wrapped in a Bloxchain governed requestAndApproveExecution. */
export function decodeExecutorCall(to:Address|null,input:Hex,executor:Address,executorAbi:Abi){
 if(to&&getAddress(to)===getAddress(executor))return decodeFunctionData({abi:executorAbi,data:input});
 const g=(ABIS as unknown as Record<string,Abi>).GuardController;
 const outer=decodeFunctionData({abi:g,data:input}) as unknown as {functionName:string;args:[{txRecord:{params:{target:Address;executionSelector:Hex;executionParams:Hex}}}]};
 if(outer.functionName!=='requestAndApproveExecution')throw new ApiError('INVALID_SCHEMA','Transaction is not a governed execution.');
 const p=outer.args[0].txRecord.params;
 if(getAddress(p.target)!==getAddress(executor))throw new ApiError('INVALID_SCHEMA','Governed execution does not target the executor.');
 return decodeFunctionData({abi:executorAbi,data:(p.executionSelector+p.executionParams.slice(2)) as Hex});
}
