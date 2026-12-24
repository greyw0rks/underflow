import assert from "node:assert/strict";
const origin=process.env.UNDERFLOW_ORIGIN||"http://127.0.0.1:3030";
const endpoint=origin+"/api/launch/activity";
const expected=[
 ["Inventory funded","Contribution","Vesting withdrawal","Vesting withdrawal","Proceeds"],
 ["Inventory funded","Contribution","Refund","Inventory returned"],
 ["Inventory funded"],
 ["Inventory funded","Contribution","Contribution","Vesting withdrawal","Vesting withdrawal","Proceeds"],
 ["Inventory funded","Contribution","Contribution","Refund","Refund","Inventory returned"]
];
async function read(query){
 const r=await fetch(endpoint+query,{signal:AbortSignal.timeout(45000)});
 assert.equal(r.status,200);assert.equal(r.headers.get("cache-control").includes("no-store"),true);
 const data=await r.json();
 assert.deepEqual(Object.keys(data).sort(),["head","items","more","unverified"]);
 for(const item of data.items){
   assert.deepEqual(Object.keys(item).sort(),["asset","block","hash","id","kind","log","wallet"]);
   assert(BigInt(data.head)>BigInt(item.block));
   assert.equal(item.asset,["Inventory funded","Inventory returned","Vesting withdrawal"].includes(item.kind)?"NOVA":"cUSDCMock");
 }
 return data;
}
const items=[];
for(let page=0;page<=100;page++){
 const data=await read("?page="+page);
 assert.equal(data.unverified,0);
 items.push(...data.items);
 if(!data.more)break;
}
assert.equal(new Set(items.map(i=>i.hash+"-"+i.log)).size,items.length);
for(const [index,kinds] of expected.entries()){
 const rows=items.filter(i=>Number(i.id)===index+1);
 const actual=rows.map(i=>i.kind);
 for(const kind of kinds){
   const n=actual.indexOf(kind);
   assert(n>=0,"Missing "+kind+" for round "+(index+1));
   actual.splice(n,1);
 }
 if(index===3||index===4){
   const participants=kind=>Array.from(new Set(rows.filter(i=>i.kind===kind).map(i=>i.wallet))).sort();
   const investors=participants("Contribution");
   assert.equal(new Set(investors).size,2);
   assert.deepEqual(participants(index===3?"Vesting withdrawal":"Refund"),investors);
 }
}
for(const kind of ["Refund","Vesting withdrawal","Contribution"]){
 const row=items.find(i=>i.kind===kind);
 const result=await read("?tx="+row.hash);
 assert.deepEqual(result.items,[row]);
}
for(const param of ["?page=-1","?tx=0x1234","?page=10001"])assert.equal((await fetch(endpoint+param)).status,400);
console.log("Launch receipts verified across 5 rounds:",items.length,"matching entries. Both investor pairs reconciled.");
