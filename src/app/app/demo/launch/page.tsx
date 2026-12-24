"use client";

import {useEffect,useReducer,useState} from "react";
import {formatUnits} from "viem";
import {ArrowUpRight,Eye,EyeOff,RotateCcw} from "lucide-react";
import {useApp} from "@/lib/app-context";
import {balance,contribution,days,empty,schedule,target,transition} from "./model";
import "./launch.css";

const format=(value:bigint)=>formatUnits(value,6).replace(/^\d+/,whole=>Number(whole).toLocaleString("en-US"));
const stages={setup:"Fund the sale",open:"Contribute",pending:"Close the round",success:"Allocation ready",vesting:"Vesting",failed:"Refund available",refunded:"Refund complete"};
export default function Launch(){
  const [sale,send]=useReducer(transition,empty);
  const [input,setInput]=useState("500");
  const [publicView,mask]=useState(false);
  const {privacyMode,togglePrivacyMode}=useApp();
  const hidden=privacyMode||publicView;
  const {phase,deposit,second,paid,history}=sale;
  const value=contribution(input);
  const {initial,total,vested}=schedule(deposit||value,second);
  const stream=phase==="vesting";
  const show=(n:bigint)=>hidden?"••••••":format(n);
  const remaining=balance-(phase==="refunded"?0n:deposit);
  useEffect(()=>{
    if(!stream||second>=days*86400)return;
    const timer=setInterval(()=>send({type:"advance",seconds:1}),1000);
    return ()=>clearInterval(timer);
  },[stream,second>=days*86400]);
  useEffect(()=>{
    const hide=()=>{if(document.hidden)mask(true)};
    document.addEventListener("visibilitychange",hide);
    return ()=>document.removeEventListener("visibilitychange",hide);
  },[]);
  return <div className="nova">
    <header><div><p className="micro-label">Launch / 01 · Local simulation</p>
      <h1>Nova Protocol<span>.</span></h1></div>
      <div className="nova-tools">
        <button className="btn btn-dark-outline btn-sm" onClick={()=>{if(privacyMode)togglePrivacyMode();mask(!hidden)}}>
          {hidden?<Eye size={16}/>:<EyeOff size={16}/>}{hidden?"Show my values":"Public view"}</button>
        <button className="btn btn-dark-outline btn-sm" onClick={()=>{send({type:"reset"});setInput("500")}}><RotateCcw size={15}/>Reset</button>
      </div>
    </header>
    <p>Fictional assets · Display masking only · No wallet, encryption or network transactions. Reloading or switching demo roles resets this round.</p>
    <div className="nova-grid">
      <section className="nova-terms">
        <div className="nova-art" aria-hidden="true">
          <svg viewBox="0 0 520 160" preserveAspectRatio="none">
            {Array.from({length:54},(_,i)=><path key={i} d={"M-10 "+(3*i)+" C160 "+(2*i-30)+" 150 100 250 90 S410 "+(4*i-30)+" 535 "+(i*3)} />)}
          </svg>
          <b>NOVA</b><small>01 / Fixed price</small>
        </div>
        <div className="nova-inner">
          <h2>Sale terms</h2>
          <dl>{[["Price per NOVA","0.05 cUSDC"],["Target and hard cap","500,000 cUSDC"],["Supply","100M NOVA"],["Sale allocation","10M NOVA · 10%"],["Per investor","50 – 5,000 cUSDC"],["Initial unlock","10% at close"],["Linear stream","90% over 180 days"]].map(([k,v])=><div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>
          <p>Full subscription releases proceeds to the project. A shortfall returns all deposits. Streams cannot be paused, cancelled or transferred.</p>
        </div>
      </section>
      <section className="nova-panel">
        <p className="micro-label">{phase==="setup"?"Project":phase==="pending"?"Scenario controls":"Investor"} · {phase==="setup"?"Unfunded":phase==="failed"||phase==="refunded"?"Sale failed":phase==="open"||phase==="pending"?"Sale open":"Target met"}</p>
        <h2 aria-live="polite">{stages[phase]}</h2>
        <p>Available balance · {show(remaining)} cUSDC</p>
        {hidden?<p>Investor amounts are masked. Choose Show my values to continue the simulation.</p>:<>
        {phase==="setup"&&<><p>Lock the full sale allocation before accepting contributions.</p>
          <button className="btn btn-primary" onClick={()=>send({type:"fund"})}>Deposit 10M NOVA <ArrowUpRight size={17}/></button></>}
        {phase==="open"&&<>
          <label>Contribution in cUSDC<input inputMode="decimal" autoComplete="off" value={input} onChange={e=>setInput(e.target.value)} maxLength={12}/></label>
          {!value?<p role="alert">Enter 50 to 5,000 with up to six decimals.</p>:<p>Preview · {show(total)} NOVA<br/>{show(initial)} at close + {show(total-initial)} streamed</p>}
          <button disabled={!value} className="btn btn-primary" onClick={()=>send({type:"deposit",input})}>Contribute</button></>}
        {phase==="pending"&&<><p>{show(deposit)} cUSDC committed. Choose how much other fictional investors contribute by closing time.</p>
          <button className="btn btn-primary" onClick={()=>send({type:"close",others:target-deposit})}>Fill the round</button>
          <button className="btn" onClick={()=>send({type:"close",others:target/2n})}>Miss the target</button></>}
        {phase==="failed"&&<button className="btn btn-primary" onClick={()=>send({type:"refund"})}>Refund {show(deposit)} cUSDC</button>}
        {phase==="refunded"&&<p>Your deposit has been returned. No stream was issued.</p>}
        {(phase==="success"||stream)&&<>
          <p>{show(total)} NOVA allocated · {show(initial)} unlocked at close</p>
          <progress max={days*86400} value={second} aria-label="Vesting time elapsed"/>
          <p>Day {Math.floor(second/86400)} of 180 · {show(paid)} NOVA withdrawn</p>
          {stream?<><strong>{show(vested-paid)} NOVA</strong><p>Available to withdraw</p>
          <button disabled={paid>=vested} className="btn btn-primary" onClick={()=>send({type:"withdraw"})}>{paid===total?"Fully withdrawn":"Withdraw available"}</button></>:
          <button className="btn btn-primary" onClick={()=>send({type:"claim"})}>Claim vesting stream</button>}
          <div className="nova-tools">{[1,90,180].map(n=><button key={n} className="btn" disabled={second>=days*86400} onClick={()=>send({type:"advance",seconds:n*86400})}>{n===180?"Finish":"+ "+n+"d"}</button>)}</div>
        </>}
        </>}
      </section>
    </div>
    <section className="nova-history"><h2>Launch Insights</h2>
      <p>Simulated ledger · {history.length} entries · Allocations record rights to future payouts.</p>
      {history.map((r,i)=><div key={i}><span>Day {Math.floor(r.second/86400)} · {r.label}</span><b>{show(r.amount)} {r.asset}</b></div>)}
    </section>
  </div>
}
