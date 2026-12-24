import {parseAbi,parseEventLogs,type TransactionReceipt,type Address} from "viem";

const abi=parseAbi([
  "event Recorded(uint256 indexed payment,uint256 indexed stream)",
  "event Settlement(uint256 indexed id,address indexed beneficiary,bool refund,bytes32 moved)",
  "event Opened(uint256 indexed id,address indexed sender,address indexed owner)",
  "event ConfidentialTransfer(address indexed from,address indexed to,bytes32 indexed amount)"
]);
type Row={token_address:string;log_index:string|number;from_address:string;to_address:string;amount_handle:string};
const same=(a:string,b:string)=>a.toLowerCase()===b.toLowerCase();

// Match the full receipt before filtering by the current database page. Each
// escrow operation emits its own event after its token transfer.
export function matchActivity(receipt:TransactionReceipt,rows:Row[],escrow:Address,token:Address){
  if(receipt.status!=="success")return [];
  const transfers=parseEventLogs({abi,logs:receipt.logs,eventName:"ConfidentialTransfer"})
    .filter(t=>same(t.address,token)).sort((a,b)=>b.logIndex-a.logIndex);
  const events=parseEventLogs({abi,logs:receipt.logs})
    .filter(e=>same(e.address,escrow)).sort((a,b)=>a.logIndex-b.logIndex);
  const records=events.filter(e=>e.eventName==="Recorded");
  let boundary=-1;
  return events.flatMap(event=>{
    if(event.eventName==="ConfidentialTransfer"||event.eventName==="Recorded")return [];
    const args=event.args;
    const opening="owner" in args;
    const transfer=transfers.find(t=>t.logIndex>boundary&&t.logIndex<event.logIndex&&
      (opening?same(t.args.from,args.sender)&&same(t.args.to,escrow):
        same(t.args.from,escrow)&&same(t.args.to,args.beneficiary)&&same(t.args.amount,args.moved)));
    boundary=event.logIndex;
    if(!transfer||!rows.some(r=>Number(r.log_index)===transfer.logIndex&&same(r.token_address,token)&&
      same(r.from_address,transfer.args.from)&&same(r.to_address,transfer.args.to)&&same(r.amount_handle,transfer.args.amount)))return [];
    const report=records.find(e=>e.logIndex>transfer.logIndex&&e.logIndex<event.logIndex&&e.args.stream===args.id);
    return [{...(report?{payment:String(report.args.payment)}:{}),id:String(args.id),kind:opening?"opened":args.refund?"refund":"withdrawal",
      beneficiary:opening?args.owner:args.beneficiary,hash:receipt.transactionHash,
      block:String(receipt.blockNumber),log:transfer.logIndex}];
  });
}
export function matchSettlements(receipt:TransactionReceipt,rows:Row[],escrow:Address,token:Address){
  return matchActivity(receipt,rows,escrow,token).filter(event=>event.kind!=="opened");
}
export function reconcile(receipt:TransactionReceipt,rows:Row[],escrow:Address,token:Address){
  return matchSettlements(receipt,rows,escrow,token).map(record=>record.kind);
}
