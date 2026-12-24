"use client";
import {useState} from "react";
import {formatUnits} from "viem";
import {units} from "./actions";

export default function AllocationPreview(){
 const [size,change]=useState("10000"),[percent,unlock]=useState(10),[days,period]=useState(180);
 const total=units(size),initial=total*BigInt(percent)/100n,remainder=total-initial;
 const valid=total>0n&&Number.isInteger(days)&&days>0&&days<=3650;
 return <details style={{marginTop:24}}>
  <summary style={{cursor:"pointer"}}>Preview an allocation schedule</summary>
  <p>Use sample NOVA amounts. This calculator stays in your browser. Live NOVA rounds unlock 10% at close. Fixed cUSDCMock streams start at 0%.</p>
  <div className="launch-form">
   <label>Sample NOVA allocation<input value={size} autoComplete="off" inputMode="decimal" onChange={e=>change(e.target.value)}/></label>
   <label>Initial unlock · {percent}%<input type="range" min="0" max="100" value={percent} onChange={e=>unlock(Number(e.target.value))}/></label>
   <label>Vesting days<input type="number" min="1" max="3650" value={days||""} onChange={e=>period(Number(e.target.value))}/></label>
  </div>
  {valid?<p aria-live="polite">{formatUnits(initial,6)} NOVA at launch · {formatUnits(remainder,6)} streamed · approximately {formatUnits(remainder/BigInt(days),6)} NOVA per day</p>:<p>Enter a positive allocation under one million with up to six decimals and 1 to 3,650 whole days.</p>}
 </details>
}
