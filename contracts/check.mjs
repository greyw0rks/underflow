import {test} from "node:test";
import assert from "node:assert/strict";
import {parseAbi,encodeEventTopics,encodeAbiParameters} from "viem";
import {reconcile,matchActivity} from "../src/lib/settlement.ts";
import {getStreamMetrics,INITIAL_STREAMS} from "../src/lib/data.ts";

const escrow="0x"+"12".repeat(20),token="0x"+"34".repeat(20),to="0x"+"56".repeat(20),handle="0x"+"ab".repeat(32);
const row={token_address:token,from_address:escrow,to_address:to,amount_handle:handle,log_index:4};
const abi=parseAbi(["event ConfidentialTransfer(address indexed from,address indexed to,bytes32 indexed amount)",
  "event Settlement(uint256 indexed id,address indexed beneficiary,bool refund,bytes32 moved)"]);
function receipt(refund){
  return {status:"success",logs:[
    {address:token,logIndex:4,topics:encodeEventTopics({abi,eventName:"ConfidentialTransfer",args:[escrow,to,handle]}),data:"0x"},
    {address:escrow,logIndex:5,topics:encodeEventTopics({abi,eventName:"Settlement",args:[3n,to]}),
      data:encodeAbiParameters([{type:"bool"},{type:"bytes32"}],[refund,handle])}
  ]};
}
test("one receipt payment even on duplicate delivery",()=>{
  assert.deepEqual(reconcile(receipt(false),[row,row],escrow,token),["withdrawal"]);
  assert.deepEqual(reconcile(receipt(true),[row],escrow,token),["refund"]);
});
test("unmatched handles, indices, tokens, parties and reverted transactions fail closed",()=>{
  for (const patch of [{log_index:3},{amount_handle:"0x00"},{token_address:escrow},{from_address:to},{to_address:token}])
    assert.deepEqual(reconcile(receipt(false),[{...row,...patch}],escrow,token),[]);
  assert.deepEqual(reconcile({...receipt(true),status:"reverted"},[row],escrow,token),[]);
});
test("schedule, freeze, resume, cancellation and last unit",()=>{
  const s={...INITIAL_STREAMS[0],allocation:10,withdrawn:0,start:new Date(1000).toISOString(),end:new Date(4000).toISOString(),status:"scheduled"};
  const at=(time,patch={})=>getStreamMetrics({...s,...patch},new Date(time));
  assert.equal(at(700).withdrawable,0);
  assert.equal(at(2000).withdrawable,3.333333);
  assert.equal(at(5000,{status:"paused",progressOverride:0.5}).withdrawable,5);
  assert.equal(at(3000,{pausedTotalMs:1000,end:new Date(5000).toISOString()}).withdrawable,3.333333);
  assert.equal(at(5000,{status:"cancelled",progressOverride:0.4,withdrawn:1}).unearned,6);
  assert.equal(at(4000).withdrawable,10);
});

import {timing} from "../src/lib/live.ts";
test("chain schedule handles pre-start cancellation, pausing and completion",()=>{
  const stream={start:500,duration:90,stopped:0,paused:0};
  assert.equal(timing(stream,499).status,"scheduled");
  assert.equal(timing(stream,545).percent,50);
  assert.equal(timing({...stream,paused:545},610).percent,50);
  assert.equal(timing({...stream,stopped:470},700).elapsed,0);
  assert.equal(timing({...stream,stopped:530},700).status,"cancelled");
  assert.equal(timing(stream,590).status,"completed");
  assert.equal(timing(stream,800).elapsed,90);
});

import {entitlement} from "../src/lib/live.ts";
test("transferred rights preserve paid units, pause time and cancellation split",()=>{
  const before=entitlement(100n,0n,10n,60n,21n,0n,99n);
  assert.deepEqual(before,{earned:18n,due:18n,refund:0n});
  const after=entitlement(100n,before.due,20n,60n,0n,45n,999n);
  assert.deepEqual(after,{earned:41n,due:23n,refund:59n});
  assert.equal(before.due+after.due+after.refund,100n);
  assert.equal(entitlement(100n,41n,20n,60n,0n,45n,999n).due,0n);
  assert.equal(entitlement(100n,0n,20n,60n,0n,12n,999n).refund,100n);
});

import {escrowFor,localId,publicId,legacy,v2} from "../src/lib/deployments.ts";
test("original stream links and new escrow token IDs remain distinct",()=>{
  assert.notEqual(v2,legacy);
  for(const id of [1n,2n]){assert.equal(escrowFor(id),legacy); assert.equal(localId(id),id)}
  for(const id of [1n,2n,15n,999n]){
    assert.equal(escrowFor(publicId(id)),v2);
    assert.equal(localId(publicId(id)),id);
  }
});

test("new escrow receipts must match the correct issuer",()=>{
  const tx=receipt(false);
  tx.logs[0].topics=encodeEventTopics({abi,eventName:"ConfidentialTransfer",args:[v2,to,handle]});
  tx.logs[1].address=v2.toLowerCase();
  const v2row={...row,from_address:v2};
  assert.deepEqual(reconcile(tx,[v2row],legacy,token),[]);
  assert.deepEqual(reconcile(tx,[v2row],v2,token),["withdrawal"]);
});

test("batched openings keep their own transfer across page boundaries",()=>{
  const opened=parseAbi(["event Opened(uint256 indexed id,address indexed sender,address indexed owner)"]);
  const logs=[],rows=[];
  for(const id of [1,2]){
    const value="0x"+String(id).repeat(64);
    logs.push({address:token,logIndex:id*2,data:"0x",topics:encodeEventTopics({abi,eventName:"ConfidentialTransfer",args:[to,escrow,value]})},
      {address:escrow,logIndex:id*2+1,data:"0x",topics:encodeEventTopics({abi:opened,eventName:"Opened",args:[BigInt(id),to,to]})});
    rows.push({...row,from_address:to,to_address:escrow,amount_handle:value,log_index:id*2});
  }
  const ids=page=>matchActivity({logs,status:"success"},page,escrow,token).map(r=>r.id);
  assert.deepEqual(ids(rows),["1","2"]);
  assert.deepEqual(ids(rows.slice(1)),["2"]);
  assert.deepEqual(ids([{...rows[0],amount_handle:rows[1].amount_handle}]),[]);
});

test("partial claims and cancellation conserve base units",()=>{
  for(const amount of [0n,1n,9999997n,2n**64n-1n]){
    for(let stop=1n;stop<=100n;stop++){
      let paid=0n;
      for(let t=1n;t<stop;t+=7n){
        const {due}=entitlement(amount,paid,1n,99n,0n,0n,t);
        paid+=due*2n/3n;
      }
      const end=entitlement(amount,paid,1n,99n,0n,stop,200n);
      assert.equal(paid+end.due+end.refund,amount);
    }
  }
});

import {empty,unit,transition,contribution,target} from "../src/app/app/demo/launch/model.ts";
const simulate=(state,...actions)=>actions.reduce((s,a)=>transition(s,typeof a==="string"?{type:a}:a),state);
const pending=simulate(empty,"fund",{type:"deposit",input:"500"});
test("Launch requires escrow and enforces contribution bounds",()=>{
  for(const value of ["49.999999","5000.000001","500.0000001","1e3","-50"])assert.equal(contribution(value),0n);
  for(const value of [50n,5000n])assert.equal(contribution(String(value)),value*unit);
  assert.equal(simulate(empty,{type:"deposit",input:"500"}),empty);
  assert.equal(simulate(pending,{type:"deposit",input:"500"},"withdraw","refund"),pending);
  assert.equal(simulate(pending,{type:"close",others:target}),pending);
});
test("Launch vests exactly once through day 180, including late claims",()=>{
  const success=simulate(pending,{type:"close",others:target-pending.deposit});
  const mid={type:"advance",seconds:90*86400};
  const first=simulate(success,"claim","withdraw","withdraw");
  assert.equal(first.paid,1000n*unit);
  assert.equal(simulate(success,mid,"claim","withdraw").paid,5500n*unit);
  const end=simulate(first,mid,"withdraw",mid,"withdraw","refund");
  assert.equal(end.paid,10000n*unit);
  assert.equal(simulate(end,"claim","withdraw"),end);
});
test("Launch refunds a missed target once without issuing a stream",()=>{
  const failed=simulate(pending,{type:"close",others:target-pending.deposit-1n});
  const refunded=simulate(failed,"claim","withdraw","refund","refund");
  assert.equal(refunded.phase,"refunded");
  assert.equal(refunded.paid,0n);
  assert.deepEqual(refunded.history.filter(r=>r.label==="Your refund").map(r=>r.amount),[pending.deposit]);
});

import {launchAbi,earnedNova,launch,cash} from "../src/lib/launch.ts";
import launchArtifact from "./Launch.json" with {type:"json"};
import {getAddress,toFunctionSelector,toEventSelector} from "viem";
test("live Launch client selectors and read outputs match compiled contract",()=>{
  assert.equal(getAddress(launch),launch);assert.equal(getAddress(cash),cash);
  for(const item of launchAbi){
    const signature=item.type==="event"?toEventSelector:toFunctionSelector;
    const match=launchArtifact.abi.find(a=>a.type===item.type&&signature(a)===signature(item));
    assert.ok(match,item.name);
    if(item.type==="function")assert.deepEqual(item.outputs.map(o=>o.type),match.outputs.map(o=>o.type));
  }
});
test("real Launch accrual at close, partial payout and completion matches test round",()=>{
  const amount=500000000n;
  assert.equal(earnedNova(amount,-1,240),0n);
  assert.equal(earnedNova(amount,0,240),1000000000n);
  assert.equal(earnedNova(amount,29,240),2087500000n);
  for(const deposit of [0n,1n,50000001n,5000000000n]){
    const d=15552000;
    assert.equal(earnedNova(deposit,d+1,d),deposit*20n);
    assert.equal(earnedNova(deposit,d/2,d),deposit*11n);
    assert(earnedNova(deposit,d-1,d)<=deposit*20n);
  }
});

import {reconcileLaunch} from "../src/lib/launch-receipts.ts";
const transferAbi=parseAbi(["event ConfidentialTransfer(address indexed from,address indexed to,bytes32 indexed amount)"]);
test("Launch verifies a contribution against the precise indexed log and canonical block",()=>{
 const hash="0x"+"44".repeat(32),blockHash="0x"+"01".repeat(32);
 const deposit={...row,transaction_hash:hash,block_hash:blockHash,block_number:"50",token_address:cash,from_address:to,to_address:launch};
 const tx={status:"success",transactionHash:hash,blockNumber:50n,blockHash,logs:[
  {address:cash,logIndex:4,topics:encodeEventTopics({abi:transferAbi,eventName:"ConfidentialTransfer",args:[to,launch,handle]}),data:"0x"},
  {address:launch,logIndex:6,topics:encodeEventTopics({abi:launchAbi,eventName:"Contributed",args:[2n,to]}),data:encodeAbiParameters([{type:"bytes32"}],[handle])}
 ]};
 const result=reconcileLaunch(tx,[deposit,deposit],launch,cash);
 assert.deepEqual(result,[{id:"2",hash,block:"50",log:4,wallet:to,kind:"Contribution",asset:"cUSDCMock"}]);
 for(const patch of [{token_address:launch},{block_hash:hash},{block_number:"51"},{transaction_hash:blockHash},{amount_handle:hash},{log_index:3},{from_address:launch},{to_address:to}]){
  assert.deepEqual(reconcileLaunch(tx,[{...deposit,...patch}],launch,cash),[]);
 }
 assert.deepEqual(reconcileLaunch({...tx,status:"reverted"},[deposit],launch,cash),[]);
 assert.deepEqual(reconcileLaunch({...tx,logs:tx.logs.slice(0,1)},[deposit],launch,cash),[]);
});
test("Launch separates NOVA vesting from cash refunds within one receipt",()=>{
 const hash="0x"+"55".repeat(32),blockHash="0x"+"ef".repeat(32);
 const rows=[],logs=[];
 for(const [i,asset] of [launch,cash].entries()){
   const index=i*3+1;
   rows.push({...row,transaction_hash:hash,block_hash:blockHash,block_number:"50",token_address:asset,from_address:launch,to_address:to,log_index:index});
   logs.push({address:asset,logIndex:index,topics:encodeEventTopics({abi:transferAbi,eventName:"ConfidentialTransfer",args:[launch,to,handle]}),data:"0x"},
    {address:launch,logIndex:index+1,topics:encodeEventTopics({abi:launchAbi,eventName:"Paid",args:[BigInt(i+1),to]}),data:encodeAbiParameters([{type:"bool"},{type:"bytes32"}],[i===1,handle])});
 }
 const tx={status:"success",transactionHash:hash,blockNumber:50n,blockHash,logs};
 assert.deepEqual(reconcileLaunch(tx,rows,launch,cash).map(x=>x.kind),["Vesting withdrawal","Refund"]);
 assert.deepEqual(reconcileLaunch(tx,rows.slice(1),launch,cash).map(x=>x.id),["2"]);
 logs[1].address=escrow;
 assert.deepEqual(reconcileLaunch(tx,rows,launch,cash).map(x=>x.kind),["Refund"]);
});

test("V2 report IDs bind to one escrow, stream and token transfer",()=>{
  const abi=parseAbi(["event Recorded(uint256 indexed payment,uint256 indexed stream)"]);
  function match(address,stream,index){
    const tx=receipt(false);
    tx.logs[1].logIndex=7;
    tx.logs.splice(1,0,{address,logIndex:index,topics:encodeEventTopics({abi,eventName:"Recorded",args:[42n,stream]}),data:"0x"});
    return matchActivity(tx,[row,row],escrow,token).map(r=>r.payment);
  }
  assert.deepEqual(match(escrow,3n,6),["42"]);
  assert.deepEqual(match(token,3n,6),[undefined]);
  assert.deepEqual(match(escrow,4n,6),[undefined]);
  assert.deepEqual(match(escrow,3n,2),[undefined]);
  assert.deepEqual(match(escrow,3n,8),[undefined]);
});

import {launchProof} from "../src/lib/launchProof.ts";
test("72 hourly relayer failures leave no result, recovery accepts only a signed response shape",async()=>{
 const ok=value=>({clearValues:[{value}],checkSignaturesArgs:{decryptionProof:"0x0123"}});
 for(let hour=0;hour<72;hour++)
   await assert.rejects(launchProof(async()=>{throw Error("offline")}),/offline/);
 await assert.rejects(launchProof(()=>new Promise(()=>{}),5),/timeout/);
 await assert.rejects(launchProof(async()=>ok(2)),/Invalid/);
 await assert.rejects(launchProof(async()=>({...ok(false),checkSignaturesArgs:{decryptionProof:"0x"}})),/Invalid/);
 for(const value of [true,false])assert.deepEqual(await launchProof(async()=>ok(value)),{success:value,signature:"0x0123"});
});

import {directory,nextEscrow} from "../src/lib/deployments.ts";
test("public links stay stable as either escrow grows and pages skip unused IDs",()=>{
 for(const b of [2n,3n,8n,20n])for(const n of [0n,1n,5n,21n]){
   const view=directory(b,n),expected=[1n,2n];
   for(const [address,count] of [[v2,b],[nextEscrow,n]])for(let i=1n;i<=count;i++){
     const id=publicId(i,address);expected.push(id);
     assert.equal(escrowFor(id),address);assert.equal(localId(id),i);
   }
   expected.sort((a,b)=>Number(b-a));
   assert.deepEqual(Array.from({length:5},(_,page)=>view.page(page)).flat(),expected);
   assert.equal(view.count,BigInt(expected.length));
   for(let i=0n;i<50n;i++)assert.equal(view.has(i),expected.includes(i));
 }
 assert.deepEqual(directory(2n,1n).page(0),[5n,4n,3n,2n,1n]);
});

import {incident} from "./p1/incident.mjs";
test("one bot issue per incident and close only the bot's matching thread on recovery",()=>{
 const opened=incident("failure",[],"log");
 assert.equal(opened.method,"POST");
 const existing={...opened.fields,user:{login:"github-actions[bot]"},number:91};
 const unrelated={...existing,user:{login:"someone-else"},number:33};
 assert.equal(incident("failure",[existing],"retry"),null);
 assert.equal(incident("success",[unrelated],"ok"),null);
 const recovery=incident("success",[unrelated,existing],"ok");
 assert.equal(recovery.path,"/91");
 assert.equal(recovery.fields.state,"closed");
 assert.equal(incident("cancelled",[existing],"stop"),null);
});

import {payroll,parsePayroll,vesting,vested,client} from "../sdk/index.ts";
test("payroll preserves micro units and CSV order",()=>{
 const plan=payroll(parsePayroll("recipient,amount\r\n"+to+",0.000001\r\n"+token+",2.3"),escrow);
 assert.equal(plan.total,2300001n);
 assert.equal(plan.items[0].recipient,to);
});
test("payroll rejects duplicate, self, excluded, malformed and out-of-range rows",()=>{
 const one={recipient:to,amount:"1"};
 for(const rows of [[],[one,one],[{...one,recipient:escrow}],[{...one,recipient:token}],[{...one,recipient:"INVALID"}],...["0","1e1","0.0000001","18446744073709.551616"].map(amount=>[{...one,amount}])])
 assert.throws(()=>payroll(rows,escrow,[token]));
 assert.throws(()=>parsePayroll("a,1,x"));
 assert.throws(()=>payroll([{...one,amount:"18446744073709.551615"},{recipient:token,amount:"1"}],escrow));
});
test("locked vesting floors fractional units and clamps before and after",()=>{
 const plan=vesting(100,1,90);
 assert.deepEqual([0,100,130,160,180].map(t=>vested(3n,plan,t)),[0n,0n,1n,3n,3n]);
 assert.equal(plan.flags,0);
 for(const minutes of [0,1.5,52560001])assert.throws(()=>vesting(100,minutes,90));
 assert.throws(()=>vesting(100,1,100));
});
test("SDK validates stream IDs and responses",async()=>{
 const row={id:"5",sender:to,owner:token,start:100,duration:120,paused:0,stopped:0,flags:0};
 const sdk=client("https://example.org",async(url,init)=>{assert.equal(init.credentials,"omit");return Response.json({streams:[row]})});
 assert.deepEqual(await sdk.stream("5"),row);
 await assert.rejects(sdk.stream("6"));await assert.rejects(sdk.stream("5&foo"));
});

import {schedule} from "../sdk/schedules.ts";
const recipients=[{recipient:to,amount:"1.25"},{recipient:token,amount:"0.000001"}];
test("recurring payroll keeps period order, exact totals and cancel-only rights",()=>{
 const {openings,total}=schedule("recurring",recipients,200,14,3,100);
 assert.equal(total,3750003n);
 assert.equal(openings.length,6);
 assert.deepEqual(openings.map(r=>r.period),[1,1,2,2,3,3]);
 assert(openings.every(r=>r.start===200+1209600*(r.period-1)&&r.seconds===1209600&&r.flags===2));
});
test("grants and batch streams lock rights and respect the minimum duration",()=>{
 const grant=schedule("grants",recipients,0,45,1,100);
 assert(grant.openings.every(r=>r.seconds===45*86400&&r.flags===0));
 assert(schedule("batch",recipients,120,1,1,100).openings.every(r=>r.seconds===60&&r.flags===0));
});
test("reject missed, overlapping, duplicate, empty and overflowing runs",()=>{
 for(const [start,days,n] of [[100,7,2],[0,7,3],[101,31,3],[101,7,13],[3153600100,7,2]])assert.throws(()=>schedule("recurring",recipients,start,days,n,100));
 for(const rows of [[],[recipients[0],recipients[0]],[{recipient:to,amount:"18446744073709"}]])assert.throws(()=>schedule("recurring",rows,110,7,2,100));
});
