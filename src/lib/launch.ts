import {parseAbi,type Address} from "viem";

export const launch="0xb191e604198Ce3B69cdaf876E920FB741Bc72d6F";
export const cash="0xbD875FBC6048461f703691793049Da082CeF9e78";
export const launchAbi=parseAbi([
 "function cash() view returns(address)",
 "function count() view returns(uint256)",
 "function rounds(uint256) view returns(address,uint64,uint64,uint64,uint8,bytes32,bytes32,bytes32)",
 "function positions(uint256,address) view returns(bytes32,bytes32,bytes32,bool)",
 "function confidentialBalanceOf(address) view returns(bytes32)",
 "function isOperator(address,address) view returns(bool)",
 "function setOperator(address,uint48)",
 "function fund(uint64,uint64,uint64) returns(uint256)",
 "function contribute(uint256,bytes32,bytes)",
 "function seal(uint256)",
 "function finalize(uint256,bool,bytes)",
 "function release(uint256)",
 "function claim(uint256)",
 "function withdraw(uint256)",
 "function refund(uint256)",
 "event Funded(uint256 indexed id,address indexed project)",
 "event Paid(uint256 indexed id,address indexed investor,bool refund,bytes32 moved)",
 "event Contributed(uint256 indexed id,address indexed investor,bytes32 moved)",
 "event Released(uint256 indexed id,bool cashPayout,bytes32 moved)",
 "event Claimed(uint256 indexed id,address indexed investor)",
 "event Closed(uint256 indexed id,bool success)"
]);
export const sale={address:launch,abi:launchAbi} as const;
export type Round={id:string;project:Address;closes:number;duration:number;target:string;phase:number};
export type Directory={rounds:Round[];timestamp:number;block:string;count:string};
export function earnedNova(deposit:bigint,elapsed:number,duration:number){
 if(!Number.isSafeInteger(duration)||duration<60||!Number.isSafeInteger(elapsed))throw Error("Invalid schedule");
 if(elapsed<0)return 0n;
 return deposit*2n+deposit*18n*BigInt(Math.min(duration,elapsed))/BigInt(duration);
}
