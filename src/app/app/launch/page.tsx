"use client";
import {DataMode} from "@/components/app/DataMode";
import Link from "next/link";
import {useEffect,useRef,useState} from "react";
import {formatUnits,getAddress,type Address,type Hex} from "viem";
import {Wallet,RefreshCw,ArrowUpRight} from "lucide-react";
import {UnderflowLogo} from "@/components/brand/UnderflowLogo";
import {FlowHeaderDecoration} from "@/components/app/primitives";
import LiveNav,{WalletChoice} from "@/components/app/LiveNav";
import {shortAddress} from "@/lib/format";
import {injected,session,disconnected,notice,preference,WalletNotice} from "@/lib/wallet";
import {launch,earnedNova,type Directory} from "@/lib/launch";
import {position,transact,units,type Action,type PrivateView} from "./actions";
import {LaunchActivity} from "./LaunchActivity";
import AllocationPreview from "./AllocationPreview";
import "../live.css";
import "./launch.css";

const explorer="https://testnet.bscscan.com/";
const fmt=(n:bigint)=>formatUnits(n,6).replace(/^\d+/,v=>Number(v).toLocaleString("en-US"));
const durationText=(n:number)=>n%86400===0?n/86400+" days":n%3600===0?n/3600+" hours":n/60+" min";
const phases=["","Open","Awaiting proof","Target met","Refundable"];

export default function LaunchPage(){
 const [directory,setDirectory]=useState<Directory>();
 const [selected,select]=useState("");
 const [account,connect]=useState<Address>();
 const [status,setStatus]=useState<Awaited<ReturnType<typeof position>>>();
 const [values,show]=useState<PrivateView>();
 const [amount,setAmount]=useState("");
 const [preview,setPreview]=useState(false);
 const [target,setTarget]=useState("500");
 const [windowSeconds,setWindow]=useState(3600);
 const [duration,setDuration]=useState(15552000);
 const [busy,setBusy]=useState(false);
 const [error,setError]=useState("");
 const [message,setMessage]=useState("");
 const [hash,setHash]=useState<Hex>();
 const [revision,refresh]=useState(0);
 const [create,setCreate]=useState(false);
 const generation=useRef(0);
 const hide=()=>{generation.current++;show(undefined);setPreview(false)};
 const round=directory?.rounds.find(r=>r.id===selected)??(!selected?directory?.rounds[0]:undefined);
 const id=round?.id;
 const reload=()=>refresh(n=>n+1);
 useEffect(()=>{
   const query=new URLSearchParams(location.search).get("id");
   if(query&&/^[1-9]\d{0,15}$/.test(query))select(query);
   const provider=injected();
   if(provider&&!disconnected())void Promise.all([provider.request({method:"eth_accounts"}),provider.request({method:"eth_chainId"})]).then(([a,c])=>{if(a[0]&&Number(c)===97&&!disconnected())connect(getAddress(a[0]))}).catch(()=>{});
   const reset=()=>{hide();connect(undefined);setStatus(undefined);setAmount("");setHash(undefined);setMessage("")};
   const mask=()=>{if(document.hidden)hide();else reload()};
   provider?.on("accountsChanged",reset);provider?.on("chainChanged",reset);
   document.addEventListener("visibilitychange",mask);
   return ()=>{generation.current++;provider?.removeListener("accountsChanged",reset);provider?.removeListener("chainChanged",reset);document.removeEventListener("visibilitychange",mask)};
 },[]);
 useEffect(()=>{
   if(!values&&!preview)return;
   const timer=setTimeout(hide,preference("liveTimeout")==="60"?60000:300000);
   return ()=>clearTimeout(timer);
 },[values,preview]);
 useEffect(()=>{
   let active=true,timer=0;
   async function load(){
     try{
       const res=await fetch("/api/launch"+(selected?"?id="+selected:""),{cache:"no-store"});
       if(!res.ok)throw Error();
       const next:Directory=await res.json();
       if(active){
         setDirectory(next);setError("");
         if(!selected&&next.rounds.length)select((next.rounds.find(r=>r.phase===1&&r.closes>next.timestamp)??next.rounds[0]).id);
       }
     }catch{if(active){hide();setError("Round unavailable. Check the number and refresh BSC data.")}}
     finally{if(active)timer=window.setTimeout(load,15000)}
   }
   void load();
   return ()=>{active=false;clearTimeout(timer)};
 },[selected,revision]);
 useEffect(()=>{
   let current=true;
   if(!account||!id)return;
   const provider=injected();
   if(!provider)return;
   void import("viem").then(async({createPublicClient,custom})=>{
     const {bscTestnet}=await import("viem/chains");
     const client=createPublicClient({chain:bscTestnet,transport:custom(provider)});
     if(await client.getChainId()!==97)throw Error();
     const p=await position({client,account},BigInt(id));
     if(current)setStatus(p);
   }).catch(()=>{if(current)setStatus(undefined)});
   return ()=>{current=false};
 },[id,account,revision,directory?.block]);
 function choose(next:string){
   hide();setStatus(undefined);setMessage("");setAmount("");select(next);setCreate(false);
   history.replaceState(null,"","/app/launch"+(next?"?id="+next:""));
   reload();
 }
 async function run(action:Action|"connect"){
   if(busy)return;
   hide();const epoch=generation.current;
   setBusy(true);setHash(undefined);setMessage("Checking wallet…");
   try{
     const s=await session();
     if(action==="connect"){disconnected(false);connect(s.account);setMessage("Connected to BSC testnet.");return}
     if(s.account!==account)throw new WalletNotice("Reconnect the selected wallet.");
     const result=await transact(s,action,BigInt(id??0),{amount,target,window:windowSeconds,duration},setMessage,setHash);
     if(!result){setMessage("Cancelled.");return}
     if(result.privateView){
       if(document.hidden||generation.current!==epoch)throw new WalletNotice("View changed. Reveal again.");
       show(result.privateView);setMessage("Private wallet snapshot. Hide it before sharing your screen.");return;
     }
     if(result.roundId)choose(result.roundId);
     setAmount("");setStatus(undefined);reload();
     setMessage("Confirmed on BSC testnet. Reveal your position to verify actual transfers.");
   }catch(e){setMessage(notice(e))}
   finally{setBusy(false)}
 }
 const button=(action:Action,text:string,disabled=false,primary=true)=><button className={primary?"lv-primary":""} disabled={busy||!!error||!account||disabled} onClick={()=>void run(action)}>{text}</button>;
 const now=directory?.timestamp??0;
 const open=round?.phase===1&&now<round.closes;
 const success=round?.phase===3;
 const failed=round?.phase===4;
 const project=account===round?.project&&!!account;
 const elapsed=round?Math.max(0,now-round.closes):0;
 const vested=round&&values&&success?earnedNova(values.deposit,elapsed,round.duration):0n;
 const amountValue=units(amount);
 const targetValue=units(target);
 const text=(value?:bigint)=>value===undefined?"••••••":fmt(value);
 return <div className="app-root lv">
  <div className="app-backdrop-grid"/>
  <header className="lv-top">
   <Link href="/"><UnderflowLogo variant="dark" size="sm"/></Link><LiveNav/>
   <WalletChoice connected={!!account} busy={busy}><button disabled={busy} onClick={()=>{if(account){disconnected(true);hide();connect(undefined);setAmount("");setStatus(undefined);setMessage("");setHash(undefined)}else void run("connect")}}><Wallet/>{account?shortAddress(account):"Connect wallet"}</button></WalletChoice>
  </header>
  <main className="launch-live">
        <DataMode />
   <div className="lv-heading">
    <div><div className="lv-kicker"><i/>BSC Testnet · 97 / Distribution</div><h1>Launch<span>.</span></h1></div>
    <div className="lv-actions">
     <button disabled={busy} aria-label="Refresh rounds" onClick={()=>{hide();reload()}}><RefreshCw/></button>
     <Link href="/app/assets">Get test tokens</Link>
     <button className="lv-primary" disabled={busy} onClick={()=>{hide();setCreate(!create)}}>{create?"Close setup":"Create round"}</button>
    </div>
   </div>
   <section className="lv-panel cl-panel"><span>Vesting</span>
    <h2>Distribute a fixed allocation</h2>
    <p>Already have cUSDCMock? Fund a linear stream for one recipient with a scheduled start. Pause, cancellation and certificate transfers are disabled.</p>
    <div className="lv-actions"><Link className="lv-primary" href="/app/streams/new?preset=vesting">New vesting stream ↗</Link><Link href="/app/streams">View streams</Link></div>
    <AllocationPreview/>
   </section>
   <h2 style={{marginTop:32}}>NOVA rounds</h2>
   <p>Test NOVA only. Contributions are encrypted. Wallets, deadlines, targets and outcomes are public. A full round can reveal individual amounts by inference.</p>
   {(error||message||hash)&&<div className="lv-notice" role="status">{error||message} {hash&&<a href={explorer+"tx/"+hash} target="_blank" rel="noreferrer">Receipt ↗</a>} {error&&<button onClick={()=>choose("")}>Latest round</button>}</div>}
   {create&&<section className="lv-panel">
    <h2>Fund a test round</h2>
    <p>Issue test NOVA into escrow at 20 NOVA per cUSDCMock. Your wallet receives the proceeds on success or the inventory on failure. Terms cannot be changed.</p>
    <fieldset disabled={busy} className="launch-form">
     <label>Target · 50 – 500,000<input inputMode="decimal" value={target} onChange={e=>setTarget(e.target.value)}/></label>
     <label>Contribution window<select value={windowSeconds} onChange={e=>setWindow(Number(e.target.value))}>{[300,900,3600,86400,604800].map(t=><option key={t} value={t}>{durationText(t)}</option>)}</select></label>
     <label>Vesting period<select value={duration} onChange={e=>setDuration(Number(e.target.value))}>{[240,3600,86400,2592000,15552000].map(t=><option key={t} value={t}>{durationText(t)}</option>)}</select></label>
    </fieldset>
    <div className="lv-actions">{button("fund","Escrow "+fmt(targetValue*20n)+" NOVA",targetValue<50000000n||targetValue>500000000000n)}</div>
   </section>}
   <div className="rounds"><div className="lv-actions">{directory?.rounds.map(r=><button key={r.id} aria-pressed={r.id===id} disabled={busy} onClick={()=>{setHash(undefined);choose(r.id)}}>#{r.id} · {r.phase===1&&now>=r.closes?"Ready to seal":phases[r.phase]}</button>)}</div>
    <form onSubmit={e=>{e.preventDefault();choose(String(new FormData(e.currentTarget).get("round")))}}><input name="round" aria-label="Round ID" placeholder="Round ID" required pattern="[1-9][0-9]{0,15}" inputMode="numeric" disabled={busy}/><button disabled={busy} aria-label="Open round"><ArrowUpRight size={18}/></button></form>
   </div>
   {!round&&!error&&<p>{directory?.count==="0"?"Create the first round.":"Reading verified rounds…"}</p>}
   {round&&<>
    <div className="lv-grid">
     <section className="lv-hero">
      <FlowHeaderDecoration/><div className="lv-kicker">NOVA / Round #{id} · {open?"Open":round.phase===1?"Ready to seal":phases[round.phase]}</div>
      <div className="lv-cash">{fmt(BigInt(round.target)*20n)} <small>NOVA</small></div>
      <p>Escrowed at launch · {fmt(BigInt(round.target))} cUSDCMock target</p>
      <div className="lv-metrics">
       <div><small>Unit price</small><strong>0.05</strong></div>
       <div><small>At close</small><strong>10%</strong></div>
       <div><small>Vesting</small><strong>{durationText(round.duration)}</strong></div>
      </div>
     </section>
     <section className="lv-paper">
      <div className="lv-kicker">Distribution / {failed?"No vesting":success?"Noncancelable":"Pending"}</div>
      <div className="lv-percent">{success?Math.min(100,10+90*elapsed/round.duration).toFixed(1):"0"}<small>% vested</small></div>
      <div className="lv-track"><div style={{width:(success?Math.min(100,10+90*elapsed/round.duration):0)+"%"}}/></div>
      <div className="lv-row"><span>Project</span><a href={explorer+"address/"+round.project} target="_blank" rel="noreferrer">{shortAddress(round.project)} ↗</a></div>
      <div className="lv-row"><span>{open?"Closes":"Closed"}</span><b>{new Date(round.closes*1000).toLocaleString()}</b></div>
      <div className="lv-row"><span>Confirmed block</span><b>{directory?.block}</b></div>
     </section>
    </div>
    <section className="lv-panel">
     <h2>{open?"Contribute privately":failed?"Recover your contribution":success?"Your vesting stream":"Settle this round"}</h2>
     {!account&&<p>Connect a BSC testnet wallet to check eligibility and manage your position.</p>}
     {account&&!status&&<p>Checking participation. Refresh if the wallet is unavailable.</p>}
     {open&&<p>One entry per wallet. Request 50 – 5,000 cUSDCMock. Transactions fill in block order. The last debit can be smaller than requested. Any excess stays in your wallet. A zero transfer still uses your entry.</p>}
     {open&&account&&status&&!status.entered&&<>
       <label>cUSDCMock amount<input type={preview?"text":"password"} inputMode="decimal" autoComplete="off" value={amount} disabled={busy} onChange={e=>setAmount(e.target.value)}/></label>
       <div className="lv-actions"><button disabled={busy} onClick={()=>setPreview(!preview)}>{preview?"Hide preview":"Preview allocation"}</button></div>
       {preview&&<p>{amountValue>=50000000n&&amountValue<=5000000000n?"Up to "+fmt(amountValue*20n)+" NOVA on success, including "+fmt(amountValue*2n)+" at close. Actual allocation depends on remaining capacity.":"Enter 50 to 5,000 with up to six decimals."}</p>}
       <p>Authorize for ten minutes, then sign a private balance check. Encryption can take a minute.</p>
       <div className="lv-actions">{!status.operator?button("authorize","Authorize Launch"):button("contribute","Contribute",amountValue<50000000n||amountValue>5000000000n)}</div>
     </>}
     {open&&status?.entered&&<p>Entry recorded. Reveal the actual funded amount below.</p>}
     {status?.entered&&values?.deposit===0n&&<p role="status">This entry moved zero tokens. There is no allocation or refund to collect.</p>}
     {round.phase===1&&!open&&<><p>Anyone can request a public yes or no result for the target.</p><div className="lv-actions">{button("seal","Seal round")}</div></>}
     {round.phase===2&&<><p>Verify the signed result to enable vesting or refunds. If the proof is pending, retry shortly.</p><div className="lv-actions">{button("finalize","Verify & finalize")}</div></>}
     {success&&<p>10% unlocks at close and the remainder accrues linearly. Claiming later preserves accrued tokens. Vesting rights cannot be transferred.</p>}
     {failed&&<p>The target was missed. Investors can recover their actual cUSDCMock contribution.</p>}
     {status&&!status.entered&&!open&&<p>No investor entry for this wallet.</p>}
     <div className="lv-actions">
      {status?.entered&&success&&!status.claimed&&button("claim","Claim vesting stream",values?.deposit===0n)}
      {status?.claimed&&success&&button("withdraw","Withdraw vested NOVA",!values||vested<=values.withdrawn)}
      {status?.entered&&failed&&button("refund","Refund cUSDCMock",!values||values.refunded>=values.deposit)}
      {project&&(success||failed)&&button("release",success?"Collect proceeds":"Recover NOVA",!values||values.released>=BigInt(round.target)*(success?1n:20n))}
      {status?.operator&&button("revoke","Revoke operator",false,false)}
     </div>
    </section>
    <section className="lv-panel">
     <div id="position" className="lv-row"><h2>Launch Insights</h2><div className="lv-actions">{values?<button onClick={hide}>Hide values</button>:button("reveal","Reveal position")}</div></div>
     <p>Reveal your wallet snapshot before withdrawing, collecting or refunding. A receipt alone cannot confirm a positive payment.</p>
     <div className="lv-metrics">
      <div><small>Contributed · cUSDCMock</small><strong>{text(values?.deposit)}</strong></div>
      {success?<><div><small>Allocation · NOVA</small><strong>{text(values&&values.deposit*20n)}</strong></div><div><small>Withdrawn · NOVA</small><strong>{text(values?.withdrawn)}</strong></div><div><small>Available · NOVA</small><strong>{text(values&&(vested>values.withdrawn?vested-values.withdrawn:0n))}</strong></div></>:failed?<div><small>Refunded · cUSDCMock</small><strong>{text(values?.refunded)}</strong></div>:null}
      <div><small>NOVA balance</small><strong>{text(values?.balance)}</strong></div>
      <div><small>cUSDCMock balance</small><strong>{text(values?.cashBalance)}</strong></div>
      {project&&(failed||success)&&<div><small>Collected · {success?"cUSDCMock":"NOVA"}</small><strong>{text(values?.released)}</strong></div>}
     </div>
    </section>
   </>}
   <LaunchActivity key={(account??"guest")+"-"+id} receipt={hash} account={account} busy={busy}/>
   <footer>Experimental · No real funds<a href={explorer+"address/"+launch} target="_blank" rel="noreferrer">Launch & NOVA contract ↗</a></footer>
  </main>
 </div>
}
