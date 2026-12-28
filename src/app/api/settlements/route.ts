import {escrows,legacy} from "@/lib/deployments";
import { Pool } from "pg";
import { createPublicClient, http, isAddress, type Hex } from "viem";
import { bscTestnet } from "viem/chains";
import { reconcile } from "@/lib/settlement";

let pool: Pool | undefined;
const reply = (message:string,status=200) => Response.json({message},{status,headers:{"Cache-Control":"no-store"}});
export async function GET(request: Request) {
  const hash=new URL(request.url).searchParams.get("tx");
  if(!hash || !/^0x[0-9a-f]{64}$/i.test(hash))return reply("Invalid transaction hash.",400);
  const {DATABASE_URL,BSC_TESTNET_RPC_URL,NEXT_PUBLIC_UNDERFLOW_ADDRESS:escrow,NEXT_PUBLIC_ERC7984_ADDRESS:token}=process.env;
  if(!DATABASE_URL || !BSC_TESTNET_RPC_URL || !escrow || !token || !isAddress(escrow) || !isAddress(token))
    return reply("Settlement indexing is not configured.",503);
  try {
    pool ??=new Pool({connectionString:DATABASE_URL,max:4,connectionTimeoutMillis:4000,statement_timeout:5000});
    const client=createPublicClient({chain:bscTestnet,transport:http(BSC_TESTNET_RPC_URL,{retryCount:0})});
    if(escrow.toLowerCase()!==legacy.toLowerCase()||await client.getChainId()!==bscTestnet.id)return reply("Index network mismatch.",503);
    const receipt=await client.getTransactionReceipt({hash:hash as Hex});
    if(receipt.status!=="success")return reply("The transaction reverted.");
    if(await client.getBlockNumber()<=receipt.blockNumber)return reply("Waiting for a second confirmation.");
    const {rows}=await pool.query(
      "SELECT token_address,log_index,from_address,to_address,amount_handle FROM underflow_private.bsc_receipts WHERE transaction_hash=$1 AND block_hash=$2 AND block_number=$3 ORDER BY log_index LIMIT 500",
      [hash.toLowerCase(),receipt.blockHash,String(receipt.blockNumber)]);
    const matches=escrows.flatMap(address=>reconcile(receipt,rows,address,token));
    return reply(matches.length ? "Indexed events matched · "+matches.join(", ")+". No amount disclosed." :
      "No matching indexed settlement yet. Only withdrawals and refunds produce settlements.");
  }catch{return reply("Could not verify the receipt against the index.",503)}
}
