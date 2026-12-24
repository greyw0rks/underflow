// Verifies the public API and canonical test round receipts without a signing key.
import {createPublicClient,http,parseEventLogs} from "viem";
import {bscTestnet} from "viem/chains";
import assert from "node:assert/strict";
import {sale,launch,launchAbi,cash} from "../src/lib/launch.ts";

const url=process.env.UNDERFLOW_ORIGIN||"http://127.0.0.1:3030";
const c=createPublicClient({chain:bscTestnet,transport:http(process.env.BSC_TESTNET_RPC_URL)});
assert.equal(await c.getChainId(),97);
assert.equal(await c.readContract({...sale,functionName:"cash"}),cash);
for(const [id,phase,target] of [[1,3,500000000],[2,4,1000000000]]){
 const response=await fetch(url+"/api/launch?id="+id);
 assert.equal(response.status,200);
 const body=await response.json();
 assert.deepEqual(Object.keys(body).sort(),["block","count","rounds","timestamp"]);
 for(const item of body.rounds)assert.deepEqual(Object.keys(item).sort(),["closes","duration","id","phase","project","target"]);
 const r=body.rounds.find(row=>row.id===String(id));
 assert.equal(r.phase,phase);assert.equal(r.target,String(target));assert.equal(r.duration,240);
 const record=await c.readContract({...sale,functionName:"rounds",args:[BigInt(id)]});
 assert.equal(record[4],phase);assert.equal(record[0],r.project);assert.equal(record[1],BigInt(r.closes));
}
assert.equal((await fetch(url+"/api/launch?id=0")).status,400);
assert.equal((await fetch(url+"/api/launch?id=9999999999")).status,404);
const fixtures=[
 [1,"Paid","0x6f8696e22daf1dc79bcbb489ef6433f96aab2462f7aef5384c7fbd8acce10425"],
 [1,"Contributed","0x0f64a229e58ba0c42c45aa2d28efd684d75acf2206d4390cab48f2cb151f1eea"],
 [2,"Contributed","0xb81be748952236691ce452796e9537f8da5252b88e33ecc086624a346a0f58e3"],
 [1,"Claimed","0x649c8b866d0fb7d78aed2e0fb02ca6d7e21f20c22eab4274add29f569784a045"],
 [1,"Paid","0x072d47eec7dbaa8145cb8580d406ea4992ccfb5e167576099832980a329401e3"],
 [2,"Paid","0xc67f6da1a79df0e975633f94692ec991d481255fe122cc2c51a66efb85764bc5"],
 [1,"Released","0xabc19a895752a2430b56ac504736dccf5d8919c3e89d9b68a977d829ea74dd18"],
 [2,"Released","0x77510c205650fc986b5b5604de3e710b23fe2dd68e30bd238efbf689765e4633"]
];
for(const [id,eventName,hash] of fixtures){
 const receipt=await c.getTransactionReceipt({hash});
 assert.equal(receipt.status,"success");
 const events=parseEventLogs({abi:launchAbi,eventName,logs:receipt.logs}).filter(e=>e.address.toLowerCase()===launch.toLowerCase());
 assert.equal(events.length,1);const event=events[0];
 assert.equal(event.args.id,BigInt(id));
 if(eventName==="Paid")assert.equal(event.args.refund,id===2);
 if(eventName==="Released")assert.equal(event.args.cashPayout,id===1);
}
console.log("Verified both rounds, metadata allowlist, invalid IDs and",fixtures.length,"receipts.");

