import {v2,nextEscrow,escrows,directory,versionOf,legacy,escrowFor,localId,publicId} from "@/lib/deployments";
import {Pool} from "pg";
import {createPublicClient,http,isAddress,getAddress,type Address,type Hex} from "viem";
import {bscTestnet} from "viem/chains";
import {matchActivity} from "@/lib/settlement";
import {liveAbi,type Snapshot} from "@/lib/live";

const rpc=createPublicClient({chain:bscTestnet,transport:http(process.env.BSC_TESTNET_RPC_URL,{timeout:9500,retryCount:1})});
let pool:Pool|undefined;
type Indexed={block_number:string;transaction_hash:Hex;block_hash:Hex;token_address:string;from_address:string;to_address:string;log_index:string;amount_handle:string};
async function ledger(token:Address,activity:boolean,page:number,head:bigint){
  if(!process.env.DATABASE_URL)return null;
  pool??=new Pool({connectionString:process.env.DATABASE_URL,max:3,connectionTimeoutMillis:11000,statement_timeout:5000});
  const {rows}=await pool.query<Indexed>(`SELECT block_number::text AS block_number,transaction_hash,block_hash,token_address,from_address,to_address,log_index,amount_handle
    FROM underflow_private.bsc_receipts WHERE lower(token_address)=lower($1) AND (lower(from_address)=ANY($2::text[]) OR ($3 AND lower(to_address)=ANY($2::text[])))
    AND block_number < $5 ORDER BY bsc_receipts.block_number DESC,log_index DESC,transaction_hash LIMIT 9 OFFSET $4`,[token,escrows.map(a=>a.toLowerCase()),activity,activity?page*8:0,head.toString()]);
  const batch=rows.slice(0,8);
  const hashes=Array.from(new Set(batch.map(row=>row.transaction_hash)));
  const receipts=await Promise.allSettled(hashes.map(hash=>rpc.getTransactionReceipt({hash})));
  const matches=receipts.flatMap(result=>{
    if(result.status==="rejected")return [];
    const receipt=result.value;
    const canonical=batch.filter(row=>row.transaction_hash.toLowerCase()===receipt.transactionHash.toLowerCase() &&
      row.block_hash.toLowerCase()===receipt.blockHash.toLowerCase() && row.block_number===String(receipt.blockNumber));
    return escrows.flatMap(escrow=>{
      const matched=matchActivity(receipt,canonical,escrow,token).filter(r=>activity||r.kind!=="opened");
      return escrow===legacy?matched.filter(r=>BigInt(r.id)<=2n):matched.map(r=>({...r,id:String(publicId(BigInt(r.id),escrow))}));
    });
  }).sort((a,b)=>Number(BigInt(b.block)-BigInt(a.block))||b.log-a.log);
  return {matches:matches.map(row=>({...row,version:versionOf(BigInt(row.id))})),more:rows.length>8,unverified:batch.length-matches.length};

}
const reply=(data:unknown,status=200)=>Response.json(data,{status,headers:{"Cache-Control":"no-store"}});
export async function GET(request:Request){
  const address=process.env.NEXT_PUBLIC_UNDERFLOW_ADDRESS, token=process.env.NEXT_PUBLIC_ERC7984_ADDRESS;
  if(!address||!token||!isAddress(address)||!isAddress(token)||!process.env.BSC_TESTNET_RPC_URL)
    return reply({error:"Live network is not configured."},503);
  const query=new URL(request.url).searchParams;
  const page=query.get("page")??"0",id=query.get("id"),activity=query.get("activity")==="1";
  if(id!==null&&!/^[1-9]\d{0,75}$/.test(id))return reply({error:"Invalid ID."},400);
  if(!/^\d{1,6}$/.test(page)||Number(page)>10000)return reply({error:"Invalid page."},400);
  if(getAddress(address)!==legacy)return reply({error:"Legacy network mismatch."},503);
  const escrow=nextEscrow;
  try{
    const [chain,head]=await Promise.all([rpc.getChainId(),rpc.getBlock()]);
    if(chain!==97)throw Error("Network mismatch");
    const base={address:escrow,abi:liveAbi} as const;
    const [asset,nextCount,prior,second,v2Count]=await rpc.multicall({allowFailure:false,blockNumber:head.number,contracts:[
      {...base,functionName:"asset"},{...base,functionName:"count"},{...base,address:legacy,functionName:"asset"},
      {...base,address:v2,functionName:"asset"},{...base,address:v2,functionName:"count"}]});
    if(asset!==getAddress(token)||prior!==asset||second!==asset)throw Error("Asset mismatch");
    const {count,has,page:idsOnPage}=directory(v2Count,nextCount);
    if(id&&!has(BigInt(id)))return reply({error:"Stream not found."},404);
    const ids=id?[BigInt(id)]:idsOnPage(Number(page));
    const [rows,owners,index,counters]=await Promise.all([
      rpc.multicall({allowFailure:false,blockNumber:head.number,contracts:ids.map(id=>({...base,address:escrowFor(id),functionName:"streams" as const,args:[localId(id)] as const}))}),
      rpc.multicall({allowFailure:false,blockNumber:head.number,contracts:ids.map(id=>({...base,address:escrowFor(id),functionName:"ownerOf" as const,args:[localId(id)] as const}))}),
      ledger(token,activity,Number(page),head.number).catch(()=>null),
      activity&&page==="0"?rpc.multicall({allowFailure:false,blockNumber:head.number-1n,contracts:[
        {...base,address:v2,functionName:"paymentCount"},{...base,functionName:"paymentCount"}
      ]}):undefined
    ]);
    const streams=rows.map(([sender,start,duration,paused,stopped,flags],i)=>({
      id:String(ids[i]),sender,owner:owners[i],start:Number(start),duration:Number(duration),paused:Number(paused),stopped:Number(stopped),flags
    }));
    return reply({escrow,token,paymentCounts:counters?{V2:String(counters[0]),Next:String(counters[1])}:undefined,block:String(head.number),timestamp:Number(head.timestamp),count:String(count),streams,settlements:index?.matches??null,more:index?.more??false,unverified:index?.unverified??0} satisfies Snapshot);
  }catch{return reply({error:"BSC testnet could not confirm this snapshot. Please retry."},503)}
}
