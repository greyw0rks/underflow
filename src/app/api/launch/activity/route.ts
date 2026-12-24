import {createPublicClient,http} from "viem";
import {bscTestnet} from "viem/chains";
import {Pool} from "pg";
import {launch,cash} from "@/lib/launch";
import {reconcileLaunch,type IndexedTransfer,type Feed} from "@/lib/launch-receipts";

const rpc=createPublicClient({chain:bscTestnet,transport:http(process.env.BSC_TESTNET_RPC_URL,{timeout:9000,retryCount:1})});
const reply=(body:unknown,status=200)=>Response.json(body,{status,headers:{"Cache-Control":"no-store"}});
let pool:Pool|undefined;

export async function GET(request:Request){
 const params=new URL(request.url).searchParams;
 const page=params.get("page")??"0",hash=params.get("tx");
 if(!/^\d{1,5}$/.test(page)||Number(page)>10000||hash!==null&&!/^0x[a-fA-F0-9]{64}$/.test(hash))
   return reply({error:"Invalid page or transaction."},400);
 try{
   if(!process.env.DATABASE_URL||await rpc.getChainId()!==97)throw Error();
   const head=await rpc.getBlockNumber();
   pool??=new Pool({connectionString:process.env.DATABASE_URL,max:2,connectionTimeoutMillis:9000,statement_timeout:6000});
   const {rows}=await pool.query<IndexedTransfer>(`
     SELECT transaction_hash, block_hash, block_number::text AS block_number, log_index,
            token_address, from_address, to_address, amount_handle
     FROM underflow_private.bsc_receipts
     WHERE block_number < $1 AND lower(token_address) IN ($2,$3)
       AND (lower(from_address)=$2 OR lower(to_address)=$2)
       AND ($4::text IS NULL OR lower(transaction_hash)=$4)
     ORDER BY bsc_receipts.block_number DESC, log_index DESC,transaction_hash
     LIMIT 9 OFFSET $5`,[String(head),launch.toLowerCase(),cash.toLowerCase(),hash?.toLowerCase()??null,Number(page)*8]);
   const batch=rows.slice(0,8);
   const hashes=Array.from(new Set(batch.map(r=>r.transaction_hash)));
   const receipts=await Promise.allSettled(hashes.map(hash=>rpc.getTransactionReceipt({hash})));
   const items=receipts.flatMap(res=>res.status==="fulfilled"?reconcileLaunch(res.value,batch,launch,cash):[])
      .sort((a,b)=>Number(BigInt(b.block)-BigInt(a.block))||b.log-a.log);
   return reply({items,more:rows.length>8,unverified:batch.length-items.length,head:String(head)} satisfies Feed);
 }catch{return reply({error:"Launch index unavailable. Retry shortly."},503)}
}
