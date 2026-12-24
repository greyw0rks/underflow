import {parseAbi,parseEventLogs,zeroAddress,type Address,type Hex,type TransactionReceipt} from "viem";

const events=parseAbi([
 "event Funded(uint256 indexed id,address indexed project)",
 "event Contributed(uint256 indexed id,address indexed investor,bytes32 moved)",
 "event Paid(uint256 indexed id,address indexed investor,bool refund,bytes32 moved)",
 "event Released(uint256 indexed id,bool cashPayout,bytes32 moved)",
 "event ConfidentialTransfer(address indexed from,address indexed to,bytes32 indexed amount)"
]);
export type IndexedTransfer={transaction_hash:Hex;block_hash:Hex;block_number:string;log_index:string|number;token_address:string;from_address:string;to_address:string;amount_handle:string};
export type Activity={id:string;hash:Hex;block:string;log:number;wallet:Address;kind:string;asset:string};
export type Feed={items:Activity[];more:boolean;unverified:number;head:string};
const same=(a:string,b:string)=>a.toLowerCase()===b.toLowerCase();

// Associate each Launch operation with its own preceding ERC-7984 transfer
// before applying the database page filter. NOVA and Launch share an address.
export function reconcileLaunch(tx:TransactionReceipt,rows:IndexedTransfer[],launch:Address,cash:Address):Activity[]{
 if(tx.status!=="success")return [];
 const logs=parseEventLogs({abi:events,logs:tx.logs}).sort((a,b)=>a.logIndex-b.logIndex);
 const transfers=logs.filter(t=>t.eventName==="ConfidentialTransfer").reverse();
 const result:Activity[]=[];
 let boundary=-1;
 for(const event of logs){
   if(event.eventName==="ConfidentialTransfer"||!same(event.address,launch))continue;
   const funded=event.eventName==="Funded";
   const incoming=event.eventName==="Contributed";
   const nova=funded||(event.eventName==="Paid"&&!event.args.refund)||(event.eventName==="Released"&&!event.args.cashPayout);
   const kind=funded?"Inventory funded":incoming?"Contribution":event.eventName==="Paid"?(nova?"Vesting withdrawal":"Refund"):(nova?"Inventory returned":"Proceeds");
   const transfer=transfers.find(t=>{
     if(t.logIndex<=boundary||t.logIndex>=event.logIndex||!same(t.address,nova?launch:cash))return false;
     const {from,to,amount}=t.args;
     if(event.eventName==="Funded")return same(from,zeroAddress)&&same(to,launch);
     if(!same(amount,event.args.moved))return false;
     if(event.eventName==="Contributed")return same(from,event.args.investor)&&same(to,launch);
     return same(from,launch)&&(event.eventName==="Released"||same(to,event.args.investor));
   });
   boundary=event.logIndex;
   if(!transfer)continue;
   const {from,to,amount}=transfer.args;
   if(!rows.some(r=>same(r.transaction_hash,tx.transactionHash)&&same(r.block_hash,tx.blockHash)
      &&r.block_number===String(tx.blockNumber)&&Number(r.log_index)===transfer.logIndex
      &&same(r.token_address,transfer.address)&&same(r.from_address,from)&&same(r.to_address,to)&&same(r.amount_handle,amount)))continue;
   const wallet=event.eventName==="Funded"?event.args.project:event.eventName==="Released"?to:event.args.investor;
   result.push({id:String(event.args.id),hash:tx.transactionHash,block:String(tx.blockNumber),log:transfer.logIndex,wallet,kind,asset:nova?"NOVA":"cUSDCMock"});
 }
 return result;
}
