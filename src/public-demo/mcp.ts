/** Stateless read-only MCP compatibility endpoint, protocol revision 2025-11-25. */
import {parseAgentRequest} from './agent';
export const MCP_VERSION='2025-11-25';
const tools=[
 {name:'discover_and_plan',description:'Resolve real ENS identities and supplier manifest, compare pinned Uniswap V3 quotes and request an advisory AI plan. Never signs or executes.',inputSchema:{type:'object',properties:{amount:{type:'string',pattern:'^0\\.\\d{1,18}$'},goal:{type:'string',enum:['fewest-authorities','highest-output']}},required:['amount','goal'],additionalProperties:false},annotations:{readOnlyHint:true,destructiveHint:false}},
 {name:'inspect_governance',description:'Read current Bloxchain owner and broadcaster role bitmaps and exact target restrictions from the governed account.',inputSchema:{type:'object',properties:{},additionalProperties:false},annotations:{readOnlyHint:true,destructiveHint:false}}
];
type Handler=(name:string,args:unknown)=>Promise<unknown>;
export async function handleMcp(input:unknown,run:Handler):Promise<{status:number;body?:unknown}>{
 const v=input as Record<string,unknown>|null;
 const id=v?.id;const validId=typeof id==='string'||typeof id==='number';
 const failure=(code:number,message:string)=>({status:200,body:{jsonrpc:'2.0',id:validId?id:null,error:{code,message}}});
 const success=(result:unknown)=>({status:200,body:{jsonrpc:'2.0',id,result}});
 if(!v||Array.isArray(v)||v.jsonrpc!=='2.0'||typeof v.method!=='string')return failure(-32600,'Invalid Request');
 if(v.method==='notifications/initialized'&&id===undefined)return {status:202};
 if(!validId)return failure(-32600,'Invalid Request');
 if(v.method==='initialize')return success({protocolVersion:MCP_VERSION,capabilities:{tools:{}},serverInfo:{name:'caelivren',version:'1.0.0'},instructions:'Public Sepolia read-only tools. No signing or execution.'});
 if(v.method==='ping')return success({});
 if(v.method==='tools/list')return success({tools});
 if(v.method!=='tools/call')return failure(-32601,'Method not found');
 const p=v.params as Record<string,unknown>|undefined;
 if(!p||typeof p.name!=='string'||!tools.some(t=>t.name===p.name))return failure(-32602,'Unknown tool');
 try{
  if(p.name==='discover_and_plan')parseAgentRequest(p.arguments);
  else if(p.arguments!==undefined&&(!p.arguments||typeof p.arguments!=='object'||Array.isArray(p.arguments)||Object.keys(p.arguments).length))throw Error('Unexpected arguments');
 }catch{return failure(-32602,'Invalid bounded tool arguments');}
 try{const result=await run(p.name,p.arguments);return success({content:[{type:'text',text:JSON.stringify(result)}]});}
 catch{return success({isError:true,content:[{type:'text',text:'Read-only tool unavailable or request outside permitted bounds.'}]});}
}
