"use client";
import {DataMode} from "@/components/app/DataMode";
import Link from "next/link";
import {useEffect,useState} from "react";
import {UnderflowLogo} from "@/components/brand/UnderflowLogo";
import "./compact.css";

const roles=["Public","Employee","Finance","Auditor"];
function Wave(){
 return <svg className="cw" viewBox="0 0 320 180" aria-hidden="true">{Array.from({length:54},(_,i)=>
 <path key={i} d={`M ${10+i*.8} ${74-i} C ${100-i} ${-130+i*10} ${210+i} ${400-i*8} ${308-i*.8} ${8+i}`} fill="none" stroke="currentColor" strokeWidth=".86"/>)}</svg>
}
export default function Compact(){
 const [role,select]=useState(0),[guided,guide]=useState(true);
 const [visible,reveal]=useState(false),[paid,pay]=useState(false),[until,grant]=useState(0);
 const [now,tick]=useState(0),[start,begin]=useState(0),[history,log]=useState<string[]>([]);
 const active=until>now;
 const elapsed=start?Math.floor((now-start)/1000):0;
 const balance=Math.floor(6000000000*(356184+Math.min(2235816,elapsed))/2592000)/1e6-(paid?250:0);
 useEffect(()=>{
  tick(Date.now());const t=setInterval(()=>tick(Date.now()),250);
  return ()=>{clearInterval(t)};
 },[]);
 function note(event:string){log(list=>[new Date().toISOString().slice(11,19)+" UTC   ·   "+event,...list].slice(0,20))}
 function change(i:number){
  const time=Date.now();tick(time);select(i);reveal(false);
  if(i===3)note((until>time?"042 allowed":"042 denied")+"   /   087 denied");
 }
 const countdown=Math.ceil((until-now)/1000);
 return <div className="compact"><main>
  <header><Link href="/"><UnderflowLogo size="md"/></Link>
   <nav aria-label="Perspective">{roles.map((name,i)=><button key={i} aria-pressed={role===i} onClick={()=>change(i)}>{name}</button>)}</nav>
   <button className="tour-toggle" onClick={()=>guide(!guided)}>{guided?"Skip tour":"Show tour"}</button>
  </header>
  <DataMode/>
  {guided&&<aside className="tour-step" aria-label="Guided walkthrough">
    <div aria-live="polite"><small>Step {role+1} of 4 · {roles[role]}</small>
    <p>{[
      "Inspect payment 087. Anyone can see the transfer, but its amount stays hidden.",
      !visible?"Reveal your simulated earnings to see the balance grow.":!paid?"Withdraw 250 demo tokens to create payment 042.":"Payment 042 is ready. Open Finance to review it.",
      !paid?"Return to Employee and withdraw 250 to create payment 042.":active?"Open Auditor to see which payment is visible.":"Grant access to payment 042 for 15 minutes. Payment 087 stays private.",
      active?"Compare payments 042 and 087. Return to Finance to revoke access, then check again.":"The auditor has no access. Grant access in Finance to share just one payment."
    ][role]}</p></div>
    {role>0&&<button onClick={()=>change(role-1)}>Back</button>}
    {role===0?<button onClick={()=>change(1)}>Next · Employee →</button>:role===1&&paid?<button onClick={()=>change(2)}>Next · Finance →</button>:role===2&&active?<button onClick={()=>change(3)}>Next · Auditor →</button>:role===3?<Link href="/app/demo">Finish tour →</Link>:null}
  </aside>}
  <div className="ct"><h1>{["Transfer record","Streams","Insights","Insights"][role]}<em>.</em></h1>
   <small>{["Sample  /  Public","Personal  /  Incoming","North Studio  /  Finance","External  /  Read only"][role]}</small></div>
  {role<2?<><div className="cpair"><section>
   <Wave/><p>{role?"Available to withdraw":"Transfer amount"}</p>
   <h2>{visible?balance.toFixed(6):"•••••••"}</h2>
   <b>{role?(visible?"cUSDCMock   /   Estimated balance":"Private balance"):"Encrypted"}</b>
  </section><section>{role?<><strong>North Studio</strong><p>6,000 cUSDCMock</p>30 days · Linear</>:<><strong>Withdrawal · 087</strong><p>North Studio</p>Payroll stream</>}</section></div>
  <article><div className="notch">{role?"Incoming":"Public receipt"}</div>
   {role?<><div><strong>{paid?"Payment 042":"Payroll stream"}</strong><p>{paid?"250 cUSDCMock withdrawn":"Accruing every second"}</p></div>
    <button onClick={()=>{if(!visible){const time=Date.now();tick(time);if(!start)begin(time);reveal(true)}else if(!paid){pay(true);note("Payment 042 created")}else change(2)}}>{!visible?"Reveal earnings":paid?"Open Insights →":"Withdraw 250"}</button></>:<><div><strong>Payment 087</strong><p>Simulated withdrawal · Amount encrypted</p></div><Link prefetch={false} href="/app/activity">Verify testnet receipts ↗</Link></>}
  </article></>:<>
   <section className="access"><div><p>{role===2?"Settled withdrawals · cUSDCMock":"Reporting permission"}</p>
    <strong>{role===2?(paid?"730.00   /   2 matched":"480.00   /   1 matched"):active?"042 only  ·  "+Math.floor(countdown/60)+":"+String(countdown%60).padStart(2,"0")+" left":until<0?"Access revoked":until?"Access expired":"No records shared"}</strong></div>
    {role===2?paid?<button onClick={()=>{const time=Date.now();tick(time);grant(until>time?-1:time+900000);note(until>time?"042 revoked":"042 granted for 15 min")}}>{active?"Revoke 042":"Grant 042 · 15 min"}</button>:<button onClick={()=>change(1)}>Try withdrawal →</button>:<b>{active?"Read only":"Access denied"}</b>}</section>
   <article className="ledger"><div className="notch">{role===2?"Payments":"Access check"}</div>
    <div><span>Payment</span><span>Source</span><span>Amount</span><span>Result</span></div>
    {(paid?["042","087"]:["087"]).map(id=>{
     const allowed=role===2||active&&id==="042";
     return <div key={id}><span>{id}</span><span>{allowed?"Withdrawal":"Restricted"}</span><span>{allowed?(id==="042"?"250":"480")+" cUSDCMock":"••••••"}</span><span>{allowed?"Allowed":"Denied"}</span></div>
    })}
   </article></>}
  <footer><span>{role?"Sample roles only · No wallet or real funds":"Amounts stay encrypted on the public ledger."}</span>
   <Link prefetch={false} href="/app/insights">Live Insights ↗</Link><button onClick={()=>{pay(false);grant(0);begin(0);log([]);guide(true);change(0)}}>Restart</button></footer>
  {role===2&&<section><strong>Recent access checks</strong>{history.map((line,i)=><p key={i}>{line}</p>)}<p>Revocation blocks future reads. It cannot erase saved copies.</p></section>}
 </main></div>
}
