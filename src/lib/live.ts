import {parseAbi, type Address, type Hex} from "viem";

export const liveAbi=parseAbi([
  "function asset() view returns (address)",
  "function count() view returns (uint256)",
  "function paymentCount() view returns (uint256)",
  "function ownerOf(uint256) view returns (address)",
  "function streams(uint256) view returns (address,uint64,uint64,uint64,uint64,uint8,bytes32,bytes32)",
  "function withdraw(uint256)",
  "function pause(uint256,bool)",
  "function cancel(uint256)",
  "function confidentialBalanceOf(address) view returns(bytes32)",
]);

export type LiveStream={
  id:string; sender:Address; owner:Address; start:number; duration:number;
  paused:number; stopped:number; flags:number;
};
export type Snapshot={
  escrow:Address;token:Address;block:string;timestamp:number;count:string;
  streams:LiveStream[];more:boolean;unverified:number;
  paymentCounts?:{V2:string;Next:string};
  settlements:{version:string;payment?:string;id:string;kind:string;hash:Hex;block:string;log:number;beneficiary:Address}[]|null;
};
export function timing(s:LiveStream,now:number){
  const elapsed=Math.min(s.duration,Math.max(0,(s.stopped||s.paused||now)-s.start));
  const status=s.stopped?"cancelled":s.paused?"paused":now<s.start?"scheduled":elapsed===s.duration?"completed":"active";
  return {elapsed,status,percent:elapsed*100/s.duration} as const;
}

// Integer division mirrors Underflow._earned, including frozen and resumed schedules.
export function entitlement(funded:bigint,paid:bigint,start:bigint,duration:bigint,paused:bigint,stopped:bigint,now:bigint){
  if(duration<=0n)throw Error("Invalid stream duration.");
  const end=stopped||paused||now;
  const elapsed=end<=start?0n:end-start>duration?duration:end-start;
  const earned=funded*elapsed/duration;
  return {earned,due:earned>paid?earned-paid:0n,refund:stopped?funded-earned:0n};
}

// Compare cumulative transfers at one block, including partial and zero refund attempts.
export function settlementStatus(expected:bigint, funded:bigint, paid:bigint, returned:bigint,
  start:bigint, duration:bigint, paused:bigint, stopped:bigint, now:bigint){
  if(funded!==expected)return "deposit mismatch";
  const {earned,refund,due}=entitlement(funded,paid,start,duration,paused,stopped,now);
  if(paid>earned||returned>refund)return "inconsistent settlement · check stream history";
  if(!stopped)return paid===funded?"fully paid":paid===0n?"funded, no payout":"funded, partial payout";
  const status=returned===refund?"refund complete":returned===0n?"refund outstanding":"partial refund";
  return "cancelled · "+status+(due>0n?" · recipient still owed":" · recipient settled")+
    (returned<refund?" · open stream and reveal totals before retrying":"");
}
