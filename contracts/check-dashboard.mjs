// Read-only smoke test for the first deployed BSC settlement. Set UNDERFLOW_ORIGIN for hosted checks.
import assert from 'node:assert/strict';
const hash='0x836a0df2c2b1b782728a00dbeb4113f75ff6e2fe4af64dd4e1999fd108c9047c';
async function read(path) {
  const response=await fetch(new URL('/api/'+path,process.env.UNDERFLOW_ORIGIN||'http://127.0.0.1:3030'),{signal:AbortSignal.timeout(60000)});
  assert.equal(response.status,200,path+' unavailable');
  return response.json();
}
const live=await read('live');
assert.equal(live.escrow.toLowerCase(),'0x49fc14e6c905dad517d6eb770e14b7e316410b92');
assert.ok(BigInt(live.count)>=5n);
assert.ok(Array.isArray(live.settlements),'Index unavailable');
for(const item of [...live.streams,...live.settlements]){
  assert.ok(Object.keys(item).every(key=>!/(balance|paid|funded|handle|amount|decrypted)/i.test(key)));
}
if(live.count==='1'){
  assert.equal(live.streams[0].id,'1');
  assert.ok(live.settlements.some(row=>row.id==='1'&&row.hash===hash&&row.log===15&&row.kind==='withdrawal'));
}
const {message}=await read('settlements?tx='+hash);
assert.match(message,/^Indexed events matched .*withdrawal/i);
console.log('Live BSC escrow and indexed stream 1 withdrawal verified at head',live.block);
const stream=await read('live?id=1');
assert.equal(stream.streams.length,1);
assert.equal(stream.streams[0].id,'1');
const activity=await read('live?activity=1');
assert.ok(Array.isArray(activity.settlements));
if(live.count==='1'&&activity.settlements.length<8){
  assert.ok(activity.settlements.some(row=>row.id==='1'&&row.kind==='opened'&&row.block==='149621444'));
  assert.ok(activity.settlements.some(row=>row.id==='1'&&row.kind==='withdrawal'&&row.hash===hash));
}
console.log('Stream details and indexed activity verified.');

// Permanent regression fixture on chain 97. The activity feed may have rolled
// past these transactions, so query each canonical receipt directly.
if(BigInt(live.count)>=2n){
  const second=(await read("live?id=2")).streams[0];
  assert.equal(second.id,"2");
  assert.equal(second.owner.toLowerCase(),"0xfd00768361c2049edd40ff587967f3980e76ba4c");
  assert.equal(second.stopped-second.start,37);
  assert.equal(second.paused,0);
  const receipts=[
    ["withdrawal","0x2a476afa1144b29f797992cab133fa7769c21329bb9c6c485dcb144daae1a46c"],
    ["refund","0x3e86af8f3667f302207435806d793b387d10507cced5ea5f3f580fa50e4aef52"],
    ["withdrawal","0xb18b5f773c05bf4af1ec87a5d883844d4702c7be91266b843a174b033e7e5aac"]
  ];
  for(const [kind,tx] of receipts){
    const {message}=await read("settlements?tx="+tx);
    assert.ok(message.startsWith("Indexed events matched")&&message.includes(kind),kind+" missing");
  }
  console.log("Stream 2 owner, frozen duration, withdrawals and refund verified.");
}
const third=await read("live?id=3");
assert.equal(third.streams[0].id,"3");
assert.equal(third.streams[0].duration,60);
assert.equal(third.streams[0].owner.toLowerCase(),"0x46b60a6ccb69c20d01628fc1831058318a8b3c24");
for(const tx of [
 "0xa7062ebce895f97a2a126c841bb8e25a7b36cb1f8291a5d83f8a5299d6a98d34",
 "0xae204243a18fe7a77caada728ce91f2da42b9dc1f747f1920da153febfaff3e8"
]){
 const {message}=await read("settlements?tx="+tx);
 assert.match(message,/^Indexed events matched .*withdrawal/i);
}
console.log("Stream 3 partial withdrawal and remainder indexed.");
const fourth=(await read("live?id=4")).streams[0];
assert.equal(fourth.id,"4");assert.equal(fourth.duration,60);
const fifth=(await read("live?id=5")).streams[0];
assert.equal(fifth.id,"5");
assert(fifth.stopped>0&&fifth.stopped<fifth.start);
for(const tx of [
 "0x756a132d8f9e6253a97bc69c1eabbdb60db093f4817ae262ad759ff35f535b2b",
 "0xbcdb6ddbbfd50ab18ed412763758a79ed045fc16f5df5a2d0483943c7a3f6fac"
])assert.match((await read("settlements?tx="+tx)).message,/^Indexed events matched .*refund/i);
console.log("V2 #4 and Next #5, including both refund receipts, verified.");
