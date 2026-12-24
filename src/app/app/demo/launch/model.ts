import {parseUnits} from "viem";

export const unit=1_000_000n;
export const days=180;
export const balance=5000n*unit;
export const target=500000n*unit;
export function contribution(input:string){
  if(!/^\d{1,5}(\.\d{1,6})?$/.test(input))return 0n;
  const amount=parseUnits(input,6);
  return amount>=50n*unit&&amount<=balance?amount:0n;
}

export function schedule(deposit:bigint,seconds:number){
  const total=deposit*20n;
  const initial=total/10n;
  const duration=days*86400;
  const elapsed=Math.max(0,Math.min(duration,Math.floor(seconds)));
  return {total,initial,vested:initial+(total-initial)*BigInt(elapsed)/BigInt(duration)};
}

type Event={label:string;amount:bigint;asset:"NOVA"|"cUSDC";second:number};
type Sale={phase:"setup"|"open"|"pending"|"success"|"vesting"|"failed"|"refunded";
  deposit:bigint;paid:bigint;second:number;history:Event[]};
export const empty:Sale={phase:"setup",deposit:0n,paid:0n,second:0,history:[]};
type Action={type:"fund"|"claim"|"refund"|"withdraw"|"reset"}|{type:"close";others:bigint}|{type:"deposit";input:string}|{type:"advance";seconds:number};
export function transition(s:Sale,a:Action):Sale{
  const entry=(label:string,amount:bigint,asset:Event["asset"])=>[...s.history,{label,amount,asset,second:s.second}];
  if(a.type==="reset")return empty;
  if(a.type==="fund"&&s.phase==="setup")return {...s,phase:"open",history:entry("Project deposit",target*20n,"NOVA")};
  if(a.type==="deposit"&&s.phase==="open"){
    const deposit=contribution(a.input);
    if(deposit)return {...s,deposit,phase:"pending",history:entry("Contribution",deposit,"cUSDC")};
  }
  if(a.type==="close"&&s.phase==="pending"&&a.others>=0n&&a.others+s.deposit<=target){
    const success=a.others+s.deposit===target;
    const history=entry("Other contributions",a.others,"cUSDC");
    if(success)history.push({label:"Treasury payout",amount:target,asset:"cUSDC",second:0});
    else history.push({label:"Returned to project",amount:target*20n,asset:"NOVA",second:0},{label:"Other refunds",amount:a.others,asset:"cUSDC",second:0});
    return {...s,phase:success?"success":"failed",history};
  }
  if(a.type==="refund"&&s.phase==="failed")return {...s,phase:"refunded",history:entry("Your refund",s.deposit,"cUSDC")};
  if(a.type==="claim"&&s.phase==="success")return {...s,phase:"vesting",history:entry("Stream allocated",s.deposit*20n,"NOVA")};
  if(a.type==="advance"&&(s.phase==="vesting"||s.phase==="success")&&Number.isSafeInteger(a.seconds)&&a.seconds>0)
    return {...s,second:Math.min(s.second+a.seconds,days*86400)};
  if(a.type==="withdraw"&&s.phase==="vesting"){
    const {vested}=schedule(s.deposit,s.second);
    if(vested>s.paid)return {...s,paid:vested,history:entry("Withdrawal",vested-s.paid,"NOVA")};
  }
  return s;
}
