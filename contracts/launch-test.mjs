// Testnet only. Transaction hashes are saved before waiting for confirmations.
import {createPublicClient,createWalletClient,http,parseAbi,encodeFunctionData,parseEventLogs,formatEther,getAddress} from 'viem';
import {privateKeyToAccount} from 'viem/accounts';
import {bscTestnet,sepolia} from 'viem/chains';
import {readFileSync,existsSync,writeFileSync} from 'node:fs';
import {createFhevmClient,setFhevmRuntimeConfig} from '@fhevm/sdk/viem';
import * as chains from '@fhevm/sdk/chains';
import assert from 'node:assert/strict';
import artifact from './Launch.json' with {type:'json'};
const opts={chain:bscTestnet,transport:http(process.env.BSC_TESTNET_RPC_URL,{timeout:20000})};
const client=createPublicClient(opts);
const wallet=name=>createWalletClient({...opts,account:privateKeyToAccount(readFileSync('.local/'+name+'.key','utf8').trim())});
const project=wallet('deployer'),buyer=wallet('live-recipient'),owner=project.account.address,user=buyer.account.address;
const token='0xbD875FBC6048461f703691793049Da082CeF9e78',standard='0xF468c93b4F9c5Fc72698d0674B7C5c61ceD124DC';
const file='.local/launch-state.json',state=existsSync(file)?JSON.parse(readFileSync(file)):{};
const save=()=>writeFileSync(file,JSON.stringify(state,null,2),{mode:0o600});
const abi=[...artifact.abi,...parseAbi(['function mint(address,uint256)','function approve(address,uint256) returns(bool)','function wrap(address,uint256)','function underlying() view returns(address)'])];
const read=(functionName,args=[],address=state.address)=>client.readContract({address,abi,functionName,args});
const clock=async()=> (await client.getBlock()).timestamp;
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const send=async(label,w,fn,args=[],to=state.address,value=0n)=>{
 if(!state[label]){
   const data=fn==='deploy'?artifact.bytecode:fn?encodeFunctionData({abi,functionName:fn,args}):'0x';
   const tx={to:fn==='deploy'?undefined:to,data,value};
   const gasPrice=await client.getGasPrice();
   const gas=await client.estimateGas({...tx,account:w.account})*125n/100n;
   assert(gasPrice<=150000000n&&gas*gasPrice<=650000000000000n&&value<=1500000000000000n);
   console.log(label,'gas cap',formatEther(gas*gasPrice));
   assert(process.argv.includes('--broadcast'),'dry run');
   state[label]=await w.sendTransaction({...tx,gas,gasPrice,type:'legacy'});save();
 }
 const receipt=await client.waitForTransactionReceipt({hash:state[label],confirmations:2,timeout:120000});
 console.log(label,receipt.status,String(receipt.blockNumber),state[label]);
 assert.equal(receipt.status,'success');
 return receipt;
};
async function main(){
 assert.equal(await client.getChainId(),97);
 assert.equal(owner.toLowerCase(),'0x67190f7005cac5e435725cdcc56e0e318590c167');
 assert.equal(user.toLowerCase(),'0x46b60a6ccb69c20d01628fc1831058318a8b3c24');
 assert.equal(await read('underlying',[],token),standard);
 const deployed=await send('deployment',project,'deploy');
 assert.equal((await client.getTransaction({hash:state.deployment})).input,artifact.bytecode);
 state.address=getAddress(deployed.contractAddress);save();
 assert.equal(await read('cash'),token);
 assert.equal(await read('decimals'),6);
 console.log('Launch',state.address);
 if(process.argv.includes('--public-round')){
   const receipt=await send('publicRound',project,'fund',[500000000000n,604800n,15552000n]);
   const id=parseEventLogs({abi,logs:receipt.logs,eventName:'Funded'})[0].args.id;
   const r=await read('rounds',[id]);
   assert.equal(r[0],owner);assert.equal(r[2],15552000n);assert.equal(r[3],500000000000n);
   console.log('Public round',String(id),'close',new Date(Number(r[1])*1000).toISOString());
   return;
 }
 if(process.argv.includes('--multi')){
   setFhevmRuntimeConfig({singleThread:true,wasmAssetLoadMode:'embedded-base64'});
   const fhe=createFhevmClient({chain:chains.bscTestnet,publicClient:client,options:{keyVerification:{chain:chains.sepolia,client:createPublicClient({chain:sepolia,transport:http('https://ethereum-sepolia-rpc.publicnode.com')})}}});
   return lifecycle(fhe,0n);
 }
 const bal=await client.getBalance({address:user});
 if(!state.gas&&bal<1200000000000000n)await send('gas',project,null,[],user,1200000000000000n-bal);
 const amount=500000000n;
 await send('mint',buyer,'mint',[user,amount*2n],standard);
 await send('approve',buyer,'approve',[token,amount*2n],standard);
 await send('wrap',buyer,'wrap',[user,amount*2n],token);
 setFhevmRuntimeConfig({singleThread:true,wasmAssetLoadMode:'embedded-base64'});
 const fhe=createFhevmClient({chain:chains.bscTestnet,publicClient:client,options:{keyVerification:{chain:chains.sepolia,client:createPublicClient({chain:sepolia,transport:http('https://ethereum-sepolia-rpc.publicnode.com')})}}});
 if(process.argv.includes('--prepare'))return;
 await lifecycle(fhe,amount);
}
async function multi(fhe,decryptor,close){
 const address=state.address;
 assert.equal(address,'0xb191e604198Ce3B69cdaf876E920FB741Bc72d6F');
 const other=wallet('flow-owner');
 assert.equal(other.account.address.toLowerCase(),'0xfd00768361c2049edd40ff587967f3980e76ba4c');
 const players=[buyer,other],unit=1000000n;
 const ask=[400n*unit,350n*unit],filled=[400n*unit,100n*unit];
 const decoders=await Promise.all(players.map(decryptor));
 const before=async(i,asset)=>read('confidentialBalanceOf',[players[i].account.address],asset);
 const balance=async(i,asset)=>decoders[i](await before(i,asset),asset);
 if(process.argv.includes('--refund-retry')){
   const receipt=await client.getTransactionReceipt({hash:state.multiFund1});
   const id=parseEventLogs({abi,logs:receipt.logs,eventName:'Funded'})[0].args.id;
   const investor=players[0].account.address;
   const totals=()=>read('positions',[id,investor]);
   assert.equal((await read('rounds',[id]))[4],4);
   assert.equal(await decoders[0]((await totals())[2]),ask[0]);
   const original=await balance(0,token);
   const retry=await send('refundRetry',players[0],'refund',[id]);
   const event=parseEventLogs({abi,logs:retry.logs,eventName:'Paid'})[0];
   assert(event.args.refund&&event.args.id===id);
   assert.equal(await decoders[0](event.args.moved,token),0n);
   assert.equal(await balance(0,token),original);
   assert.equal(await decoders[0]((await totals())[2]),ask[0]);
   console.log('Duplicate refund moved zero and left balances unchanged');
   return;
 }
 const proofs=[[],[]];
 for(const [i,w] of players.entries()){
   const investor=w.account.address;
   const gas=await client.getBalance({address:investor});
   if(!state['multiGas'+i]&&gas<820000000000000n)await send('multiGas'+i,project,null,[],investor,900000000000000n-gas);
   const wrap=ask[i]*2n;
   await send('multiMint'+i,w,'mint',[investor,wrap],standard);
   await send('multiApprove'+i,w,'approve',[token,wrap],standard);
   await send('multiWrap'+i,w,'wrap',[investor,wrap],token);
   if(!state['initialCash'+i]){
     state['initialCash'+i]=await before(i,token);
     state['initialNova'+i]=await before(i,address);save();
   }
   assert(await decoders[i](state['initialCash'+i],token)>=wrap);
   for(let k=0;k<2;k++){
     if(!state['entry'+k+i]){
       proofs[k][i]=await fhe.encryptValue({contractAddress:address,userAddress:investor,value:{type:'uint64',value:ask[i]}});
       console.log('Proof ready',k,i);
     }
   }
 }
 for(const [i,w] of players.entries()){
   if(!state['entry1'+i]&&!await read('isOperator',[w.account.address,address],token))
     await send('multiOperator'+i+'-'+await clock(),w,'setOperator',[address,Number(await clock())+600],token);
 }
 const ids=[];
 for(let k=0;k<2;k++){
   const receipt=await send('multiFund'+k,project,'fund',[(k?1000n:500n)*unit,120n,60n]);
   const id=parseEventLogs({abi,logs:receipt.logs,eventName:'Funded'})[0].args.id;
   ids.push(id);
   for(const [i,w] of players.entries()){
     const proof=proofs[k][i];
     await send('entry'+k+i,w,'contribute',[id,proof?.encryptedValue,proof?.inputProof]);
   }
 }
 for(const [i,w] of players.entries())await send('multiRevoke'+i,w,'setOperator',[address,0],token);
 const initial=async i=>decoders[i](state['initialCash'+i],token);
 const pos=(k,i)=>read('positions',[ids[k],players[i].account.address]);
 for(let i=0;i<2;i++){
   assert.equal(await decoders[i]((await pos(0,i))[0]),filled[i]);
   assert.equal(await decoders[i]((await pos(1,i))[0]),ask[i]);
   if(!state['multiRefund'+i])assert.equal(await balance(i,token),await initial(i)-filled[i]-ask[i]);
   console.log('Verified capped debit and failed-round entry',i);
 }
 await close(ids[0],'multiWon',true);
 await close(ids[1],'multiLost',false);
 for(const [i,w] of players.entries()){
   await send('multiRefund'+i,w,'refund',[ids[1]]);
   assert.equal(await decoders[i]((await pos(1,i))[2]),ask[i]);
   assert.equal(await balance(i,token),await initial(i)-filled[i]);
   await send('multiClaim'+i,w,'claim',[ids[0]]);
 }
 const round=await read('rounds',[ids[0]]);
 while(await clock()<round[1]+round[2])await sleep(3000);
 for(const [i,w] of players.entries()){
   await send('multiPayout'+i,w,'withdraw',[ids[0]]);
   assert.equal(await balance(i,address),await decoders[i](state['initialNova'+i],address)+filled[i]*20n);
   assert.equal(await decoders[i]((await pos(0,i))[1]),filled[i]*20n);
   console.log('Verified refund and full NOVA entitlement',i);
 }
 const admin=await decryptor(project);
 for(const [k,id] of ids.entries()){
   await send('multiRelease'+k,project,'release',[id]);
   assert.equal(await admin((await read('rounds',[id]))[7]),(k?20000n:500n)*unit);
 }
 console.log('Multi-investor checks passed',ids.map(String));
}
async function lifecycle(fhe,amount){
 const address=state.address;
 const decryptor=async signer=>{
   const transportKeyPair=await fhe.generateTransportKeyPair();
   const signedPermit=await fhe.signDecryptionPermit({contractAddresses:[address,token],signer:{signTypedData:params=>signer.signTypedData({...params,account:signer.account})},signerAddress:signer.account.address,transportKeyPair,startTimestamp:Number(await clock())-30,durationSeconds:86400});
   return async (encryptedValue,contractAddress=address)=>{
     if(BigInt(encryptedValue)===0n)return 0n;
     for(let i=0;;i++){
       try{return BigInt((await fhe.decryptValue({encryptedValue,contractAddress,transportKeyPair,signedPermit})).value)}
       catch(e){if(i>=3)throw e;await sleep(4000)}
     }
   }
 };
 if(process.argv.includes('--multi'))return multi(fhe,decryptor,close);
 const decode=await decryptor(buyer);
 const cashBalance=async()=>decode(await read('confidentialBalanceOf',[user],token),token);
 if(!state.successDeposit){
   const before=await cashBalance();
   assert(before>=amount*2n);
   console.log('Wrapped balance verified');
   // Save only the public ciphertext handle for subsequent balance-delta checks.
   state.before=await read('confidentialBalanceOf',[user],token);save();
 }
 const open=async(success)=>{
   const label=success?'success':'failure';
   let proof;
   if(!state[label+'Deposit']){
     proof=await fhe.encryptValue({contractAddress:address,userAddress:user,value:{type:'uint64',value:amount}});
     console.log(label,'proof ready');
     if(!await read('isOperator',[user,address],token))await send('operator'+await clock(),buyer,'setOperator',[address,Number(await clock())+600],token);
   }
   const receipt=await send(label+'Fund',project,'fund',[success?amount:amount*2n,success?120n:90n,240n]);
   const id=parseEventLogs({abi,logs:receipt.logs,eventName:'Funded'})[0].args.id;
   await send(label+'Deposit',buyer,'contribute',[id,proof?.encryptedValue,proof?.inputProof]);
   return id;
 };
 const a=await open(true),b=await open(false);
 await send('revoke',buyer,'setOperator',[address,0],token);
 const pos=id=>read('positions',[id,user]);
 for(const id of [a,b])assert.equal(await decode((await pos(id))[0]),amount);
 console.log('Contributions decrypted and verified');
 const deny=async(fn,id,account=user)=>{
   await assert.rejects(client.simulateContract({account,address,abi,functionName:fn,args:[id]}),/revert/i);
   console.log('Rejected',fn,String(id));
 };
 async function close(id,label,expected){
   let round=await read('rounds',[id]);
   while(await clock()<round[1])await sleep(3500);
   await send(label+'Seal',project,'seal',[id]);
   round=await read('rounds',[id]);
   let proof;
   if(!state[label+'Finalize']){
     for(let i=0;;i++){
       try{proof=await fhe.decryptPublicValuesWithSignatures({encryptedValues:[round[6]]});break}
       catch(e){if(i>=4)throw e;await sleep(3500)}
     }
     const result=String(proof.clearValues[0].value);
     assert(expected?['1','true'].includes(result):['0','false'].includes(result));
   }
   await send(label+'Finalize',project,'finalize',[id,expected,proof?.checkSignaturesArgs.decryptionProof]);
   assert.equal((await read('rounds',[id]))[4],expected?3:4);
 }
 await close(a,'success',true);
 await send('claim',buyer,'claim',[a]);
 const first=await send('first',buyer,'withdraw',[a]);
 const round=await read('rounds',[a]);
 const elapsed=(await client.getBlock({blockNumber:first.blockNumber})).timestamp-round[1];
 const expected=elapsed>=round[2]?amount*20n:amount*2n+amount*18n*elapsed/round[2];
 const moved=receipt=>parseEventLogs({abi,logs:receipt.logs,eventName:'Paid'})[0].args.moved;
 assert.equal(await decode(moved(first)),expected);
 console.log('Initial and linear accrual verified at second',String(elapsed));
 await close(b,'failure',false);
 await send('refund',buyer,'refund',[b]);
 assert.equal(await decode((await pos(b))[2]),amount);
 assert.equal(await cashBalance()+amount,await decode(state.before,token));
 console.log('Refund credit verified');
 await deny('refund',a);await deny('withdraw',b);await deny('claim',b);await deny('claim',a);await deny('withdraw',a,owner);
 const admin=await decryptor(project);
 for(const [id,label,value] of [[a,'proceeds',amount],[b,'returnInventory',amount*40n]]){
   await send(label,project,'release',[id]);
   assert.equal(await admin((await read('rounds',[id]))[7]),value);
 }
 while(await clock()<round[1]+round[2])await sleep(4000);
 const last=await send('last',buyer,'withdraw',[a]);
 assert.equal(await decode(moved(last)),amount*20n-expected);
 assert.equal(await decode((await pos(a))[1]),amount*20n);
 assert.equal(await decode(await read('confidentialBalanceOf',[user])),amount*20n);
 console.log('Full NOVA balance and final withdrawal verified');
}
main().catch(e=>{console.log(e.name,e.shortMessage||e.message.slice(0,130),e.details?.slice(0,90),e.stack?.split('\n').find(l=>l.includes('launch-test.mjs')));process.exitCode=1});
