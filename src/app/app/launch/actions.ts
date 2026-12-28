import {launchProof} from "@/lib/launchProof";
import {formatUnits,parseUnits,parseEventLogs,type Hex,type Address} from "viem";
import {cash,sale,launch,launchAbi} from "@/lib/launch";
import {WalletNotice,session,confidential} from "@/lib/wallet";

export type Action="authorize"|"revoke"|"contribute"|"claim"|"withdraw"|"refund"|"release"|"seal"|"finalize"|"fund"|"reveal";
export function units(value:string){
  return /^\d{1,6}(\.\d{1,6})?$/.test(value)?parseUnits(value,6):0n;
}
export type PrivateView={deposit:bigint;withdrawn:bigint;refunded:bigint;released:bigint;balance:bigint;cashBalance:bigint};
type Session=Awaited<ReturnType<typeof session>>;
export async function position(s:Pick<Session,"client"|"account">,id:bigint){
 const {client,account}=s;
 const [p,operator]=await Promise.all([
   client.readContract({...sale,functionName:"positions",args:[id,account]}),
   client.readContract({...sale,address:cash,functionName:"isOperator",args:[account,launch]})
 ]);
 return {entered:BigInt(p[0])!==0n,claimed:p[3],operator};
}
export async function transact(s:Session,action:Action,id:bigint,form:{amount:string;target:string;window:number;duration:number},
 update:(msg:string)=>void,submitted:(hash:Hex)=>void){
 const {client,wallet,account}=s;
 const [block,asset]=await Promise.all([client.getBlock(),client.readContract({...sale,functionName:"cash"})]);
 if(asset!==cash)throw new WalletNotice("Unexpected payment asset.");
 const guard=async()=>{
   if((await wallet.getAddresses())[0]!==account||await client.getChainId()!==97)throw new WalletNotice("Wallet changed. Reconnect first.");
 };
 const base={...sale,account} as const;
 const round=await client.readContract({...sale,functionName:"rounds",args:[id]});
 const check=async()=>{
   update("Sign a one-day permit for a private balance check.");
   const fhe=await confidential(s);
   const transportKeyPair=await fhe.generateTransportKeyPair();
   const signedPermit=await fhe.signDecryptionPermit({contractAddresses:action==="reveal"?[launch,cash]:[cash],signer:wallet,signerAddress:account,transportKeyPair,startTimestamp:Number(block.timestamp)-60,durationSeconds:86400});
   const decode=async(encryptedValue:Hex,contractAddress:Address=launch)=>BigInt(encryptedValue)===0n?0n:BigInt((await fhe.decryptValue({encryptedValue,contractAddress,transportKeyPair,signedPermit})).value);
   const cashBalance=await decode(await client.readContract({...sale,address:cash,functionName:"confidentialBalanceOf",args:[account]}),cash);
   return {decode,cashBalance,fhe};
 };
 let hash:Hex;
 if(action==="reveal"){
   const {decode,cashBalance}=await check();
   const [d,w,f]=await client.readContract({...sale,functionName:"positions",args:[id,account]});
   const balanceHandle=await client.readContract({...sale,functionName:"confidentialBalanceOf",args:[account]});
   update("Decrypting your settlement records…");
   const [deposit,withdrawn,refunded,balance,released]=await Promise.all([
     decode(d),decode(w),decode(f),decode(balanceHandle),account===round[0]?decode(round[7]):0n
   ]);
   await guard();
   return {privateView:{deposit,withdrawn,refunded,balance,released,cashBalance}};
 }
 if(action==="authorize"||action==="revoke"){
   if(action==="authorize"&&!confirm("Allow the Launch contract to move cUSDCMock for 10 minutes? This token permission has no amount limit. You can revoke it here."))return;
   hash=await wallet.writeContract({...base,address:cash,functionName:"setOperator",args:[launch,action==="authorize"?Number(block.timestamp)+600:0]});
 }else if(action==="fund"){
   const target=units(form.target);
   if(target<50000000n||target>500000000000n)throw new WalletNotice("Enter a target from 50 to 500,000 cUSDCMock.");
   if(!confirm("Issue and escrow "+formatUnits(target*20n,6)+" test NOVA? The target, deadlines and project wallet will be public and fixed."))return;
   hash=await wallet.writeContract({...base,functionName:"fund",args:[target,BigInt(form.window),BigInt(form.duration)]});
 }else if(action==="contribute"){
   const value=units(form.amount);
   if(value<50000000n||value>5000000000n)throw new WalletNotice("Request 50 to 5,000 with at most six decimal places.");
   if(round[4]!==1||block.timestamp>=round[1])throw new WalletNotice("This round has closed.");
   const status=await position(s,id);
   if(!status.operator||status.entered)throw new WalletNotice("Check authorization and participation first.");
   if(!confirm("Contribute once to round #"+id+" for "+round[0]+"? The contract caps your debit at the remaining capacity. Even a zero debit uses this wallet’s entry. Sign a private balance check first."))return;
   const {cashBalance,fhe}=await check();
   if(cashBalance<value)throw new WalletNotice("Insufficient confidential funds. Wrap test tokens in Assets.");
   update("Encrypting the contribution…");
   const proof=await fhe.encryptValue({contractAddress:launch,userAddress:account,value:{type:"uint64",value}});
   await guard();
   if((await client.getBlock()).timestamp>=round[1])throw new WalletNotice("The round closed while preparing the transaction.");
   hash=await wallet.writeContract({...base,functionName:"contribute",args:[id,proof.encryptedValue,proof.inputProof]});
 }else if(action==="finalize"){
   if(round[4]!==2)throw new WalletNotice("Seal the round first.");
   update("Obtaining the signed public result from Zama…");
   const proof=await launchProof(async()=>{
     const fhe=await confidential(s);
     return fhe.decryptPublicValuesWithSignatures({encryptedValues:[round[6]]});
   }).catch(()=>{throw new WalletNotice("Proof unavailable. No transaction submitted. Refresh the round and retry verification later.")});
   const latest=await client.readContract({...sale,functionName:"rounds",args:[id]});
   if(latest[4]!==2||latest[6]!==round[6])throw new WalletNotice("Round changed. Refresh before continuing.");
   await guard();
   hash=await wallet.writeContract({...base,functionName:"finalize",args:[id,proof.success,proof.signature]});
 }else{
   if(!confirm("Confirm "+action+" on round #"+id+" from "+account+"?"))return;
   const request={...base,functionName:action,args:[id]} as const;
   await client.simulateContract(request);
   hash=await wallet.writeContract(request);
 }
 submitted(hash);update("Waiting for two BSC confirmations…");
 const receipt=await client.waitForTransactionReceipt({hash,confirmations:2,timeout:120000});
 if(receipt.status!=="success")throw new WalletNotice("The transaction reverted.");
 const funded=parseEventLogs({abi:launchAbi,eventName:"Funded",logs:receipt.logs}).find(l=>l.address.toLowerCase()===launch.toLowerCase());
 return {roundId:funded?.args.id.toString(),confirmed:true};
}
