import {createPublicClient,http} from "viem";
import {bscTestnet} from "viem/chains";
import {cash,sale,type Directory} from "@/lib/launch";

const rpc=createPublicClient({chain:bscTestnet,transport:http(process.env.BSC_TESTNET_RPC_URL,{timeout:10000,retryCount:1})});
const reply=(body:unknown,status=200)=>Response.json(body,{status,headers:{"Cache-Control":"no-store"}});
export async function GET(request:Request){
 const id=new URL(request.url).searchParams.get("id");
 if(id!==null&&!/^[1-9]\d{0,15}$/.test(id))return reply({error:"Invalid round."},400);
 try{
  const [chain,head]=await Promise.all([rpc.getChainId(),rpc.getBlock()]);
  const blockNumber=head.number;
  const [asset,count]=await rpc.multicall({blockNumber,allowFailure:false,contracts:[
   {...sale,functionName:"cash"},{...sale,functionName:"count"}
  ]});
  if(chain!==97||asset!==cash)throw Error();
  if(id&&BigInt(id)>count)return reply({error:"Round not found."},404);
  const ids=Array.from({length:Number(count>8n?8n:count)},(_,i)=>count-BigInt(i));
  if(id&&!ids.includes(BigInt(id)))ids.push(BigInt(id));
  const rows=await rpc.multicall({blockNumber,allowFailure:false,contracts:ids.map(n=>({...sale,functionName:"rounds" as const,args:[n] as const}))});
  const rounds=rows.map(([project,closes,duration,target,phase],i)=>({id:String(ids[i]),project,closes:Number(closes),duration:Number(duration),target:String(target),phase}));
  return reply({rounds,block:String(blockNumber),timestamp:Number(head.timestamp),count:String(count)} satisfies Directory);
 }catch{return reply({error:"Unable to verify Launch on BSC testnet."},503)}
}
