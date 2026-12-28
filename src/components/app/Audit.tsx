"use client";
import {notice,WalletNotice,preference} from "@/lib/wallet";
import {useState,useEffect,useRef} from "react";
import {createPublicClient,custom,parseAbi,isAddress,zeroAddress,formatUnits,parseEventLogs,type Address,type Hex} from "viem";
import {bscTestnet} from "viem/chains";
import {injected,session,confidential} from "@/lib/wallet";
import {v2,nextEscrow,publicId} from "@/lib/deployments";
import {shortAddress} from "@/lib/format";
const abi=parseAbi([
 "function paymentCount() view returns(uint256)",
 "function grantCount() view returns(uint256)",
 "function streams(uint256) view returns(address,uint64,uint64,uint64,uint64,uint8,bytes32,bytes32)",
 "function payments(uint256) view returns(uint256,uint64,uint64,bool,address,bytes32)",
 "function grants(uint256) view returns(address,address,address,uint64,uint64,uint64,uint64,uint64)",
 "function selectedPayments(uint256) view returns(uint256[])",
 "function grant(address,uint64,uint64,uint64,uint256[]) returns(uint256)",
 "function revoke(uint256)",
 "event Granted(uint256 indexed id,address indexed sender,address indexed reader)"
]);

type Payment={id:bigint;stream:bigint;at:number;height:string;refund:boolean;payee:Address;handle:Hex;sender:Address};
type Grant={id:bigint;sender:Address;reader:Address;scope:Address;created:number;until:number;revoked:number;since:number;through:number;ids:readonly bigint[]};
const eq=(a:string,b:string)=>a.toLowerCase()===b.toLowerCase();
const date=(v:number)=>new Date(v*1000).toLocaleString();
const current=(g:Grant,now:number)=>!g.revoked&&now<g.until;
const ids=(count:bigint,page:number)=>Array.from({length:12},(_,i)=>count-BigInt(page*12+i)).filter(id=>id>0n);
const time=(s:string)=>Math.floor(Date.parse(s)/1000);
export function Audit({account,timeout}:{account:Address;timeout:number}){
 const [locked,setLocked]=useState(false);
 const [address,setAddress]=useState<Address>(nextEscrow);
 return <>
   <label>Report escrow <select disabled={locked} value={address} onChange={e=>setAddress(e.target.value===v2?v2:nextEscrow)}>
    <option value={nextEscrow}>Next</option><option value={v2}>V2</option>
   </select></label>
   <EscrowReports key={address} account={account} timeout={timeout} address={address} lock={setLocked}/>
 </>;
}
function EscrowReports({account,timeout,address,lock}:{account:Address;timeout:number;address:Address;lock:(busy:boolean)=>void}){
 const base={abi,address} as const;
 const [rows,setRows]=useState<Payment[]>([]),[grants,setGrants]=useState<Grant[]>([]);
 const [reader,setReader]=useState(""),[label,setLabel]=useState(""),[expiry,setExpiry]=useState("");
 const [from,setFrom]=useState(""),[to,setTo]=useState(""),[stream,setStream]=useState("");
 const [chosen,select]=useState<bigint[]>([]),[msg,setMsg]=useState("Reading settlement permissions…");
 const [hash,setHash]=useState<Hex>(),[busy,setBusy]=useState(false),[revision,setRevision]=useState(0);
 const [page,turn]=useState(0),[more,setMore]=useState(false);
 const [report,show]=useState<{grant:bigint;values:bigint[];records:Payment[]}>();
 const epoch=useRef(0);
 const [history,record]=useState<string[]>([]);
 const log=(event:string,id?:bigint)=>record(old=>[new Date().toISOString()+" · "+event+(id?" · Grant #"+id:""),...old].slice(0,50));
 useEffect(()=>{
   const hide=()=>{if(document.hidden){epoch.current++;show(undefined)}};
   document.addEventListener("visibilitychange",hide);
   return ()=>{epoch.current++;document.removeEventListener("visibilitychange",hide)};
 },[]);
 const clear=()=>{epoch.current++;show(undefined)};
 const labelKey=(id:bigint)=>"underflow:97:"+address+":"+account+":"+id;
 const readClient=()=>createPublicClient({chain:bscTestnet,transport:custom(injected()!)});
 async function payment(c:ReturnType<typeof readClient>,id:bigint):Promise<Payment>{
   const [stream,at,height,refund,payee,handle]=await c.readContract({...base,functionName:"payments",args:[id]});
   const [sender]=await c.readContract({...base,functionName:"streams",args:[stream]});
   return {id,stream:publicId(stream,address),at:Number(at),height:String(height),refund,payee,handle,sender};
 }
 async function grant(c:ReturnType<typeof readClient>,id:bigint):Promise<Grant>{
   const [sender,reader,scope,created,until,revoked,since,through]=await c.readContract({...base,functionName:"grants",args:[id]});
   const selected=await c.readContract({...base,functionName:"selectedPayments",args:[id]});
   return {id,sender,reader,scope,created:Number(created),until:Number(until),revoked:Number(revoked),since:Number(since),through:Number(through),ids:selected};
 }
 useEffect(()=>{
   let stopped=false;
   async function load(){
    try{
      const c=readClient();
      if(await c.getChainId()!==97)throw Error();
      const [pc,gc]=await Promise.all([c.readContract({...base,functionName:"paymentCount"}),c.readContract({...base,functionName:"grantCount"})]);
      const [ps,gs]=await Promise.all([Promise.all(ids(pc,page).map(id=>payment(c,id))),Promise.all(ids(gc,page).map(id=>grant(c,id)))]);
      if(stopped)return;
      setRows(ps.filter(p=>eq(p.sender,account)));setGrants(gs.filter(g=>eq(g.sender,account)||eq(g.reader,account)));
      setMore(pc>BigInt((page+1)*12)||gc>BigInt((page+1)*12));setMsg(m=>m.startsWith("Reading")?"":m);
    }catch{if(!stopped){clear();setGrants([]);setRows([]);select([]);setMsg("Cannot verify the BSC permissions. Refresh and retry.")}}
   }
   void load();
   return ()=>{stopped=true};
 },[page,revision,account]);
 useEffect(()=>{
   if(!report)return;
   let stopped=false;
   const hide=()=>{if(document.hidden)clear()};
   const check=async()=>{try{
     const g=await grant(readClient(),report.grant);
     if(!stopped&&!current(g,Date.now()/1000)){log("Access ended",g.id);clear();setRevision(x=>x+1);setMsg("Access ended. Report hidden.")}
   }catch{if(!stopped)clear()}};
   const timer=setTimeout(clear,timeout*1000),poll=setInterval(check,5000);
   const expire=setTimeout(()=>{if(Date.now()>=(grants.find(g=>g.id===report.grant)?.until??0)*1000)log("Grant expired",report.grant);clear()},Math.min(timeout*1000,Math.max(0,(grants.find(g=>g.id===report.grant)?.until??0)*1000-Date.now())));
   document.addEventListener("visibilitychange",hide);
   return ()=>{stopped=true;clearTimeout(timer);clearTimeout(expire);clearInterval(poll);document.removeEventListener("visibilitychange",hide)};
 },[report,timeout,grants]);
 const available=rows.filter(p=>(!stream||String(p.stream)===stream)&&(!from||p.at>=time(from))&&(!to||p.at<=time(to)+59));
 const picked=available.filter(p=>chosen.includes(p.id)).sort((a,b)=>Number(a.id-b.id));
 async function run(action:"grant"|"revoke"|"read",item?:Grant){
   clear();const start=epoch.current;setHash(undefined);lock(true);setBusy(true);setMsg("Checking wallet…");
   try{
     const s=await session();
     if(!eq(s.account,account))throw new WalletNotice("Reconnect the original wallet.");
     const c=readClient();
     const now=Number((await c.getBlock()).timestamp);
     if(action==="read"&&item){
       const g=await grant(c,item.id);
       if(!eq(g.reader,account)||!current(g,now))throw new WalletNotice("Access expired or revoked.");
       const records=await Promise.all(g.ids.map(id=>payment(c,id)));
       const fhe=await confidential(s),transportKeyPair=await fhe.generateTransportKeyPair();
       setMsg("Sign a delegated permit to read the selected payments.");
       const signedPermit=await fhe.signDecryptionPermit({contractAddresses:[address],delegatorAddress:g.scope,signer:s.wallet,signerAddress:account,transportKeyPair,startTimestamp:now-30,durationSeconds:86400});
       const values:bigint[]=[];
       for(const p of records){
         const result=await fhe.decryptValue({encryptedValue:p.handle,contractAddress:address,signedPermit,transportKeyPair});
         values.push(BigInt(result.value));
       }
       const latest=await grant(c,g.id);
       if(!eq((await s.wallet.getAddresses())[0],account)||await c.getChainId()!==97||!current(latest,Math.max(Number((await c.getBlock()).timestamp),Date.now()/1000))||start!==epoch.current||document.hidden)throw new WalletNotice("Access changed. Report hidden.");
       log("Report revealed",g.id);
       show({grant:g.id,records,values});setMsg("");return;
     }
     let tx:Hex;
     if(action==="grant"){
       if(!isAddress(reader)||eq(reader,account)||eq(reader,address)||reader===zeroAddress||!picked.length||!expiry||time(expiry)<=now)throw new WalletNotice("Choose payments, a different auditor and a future expiry.");
       const since=from?time(from):Math.min(...picked.map(p=>p.at)),through=to?time(to)+59:Math.max(...picked.map(p=>p.at));
       if(!confirm("Allow "+reader+" to read "+(address===v2?"V2":"Next")+" payments "+picked.map(p=>p.id).join(", ")+" until "+date(time(expiry))+"? The scope and addresses are public. Revocation cannot erase prior disclosures.")){setMsg("Cancelled.");return}
       tx=await s.wallet.writeContract({...base,account,functionName:"grant",args:[reader,BigInt(since),BigInt(through),BigInt(time(expiry)),picked.map(p=>p.id)]});
     }else{
       if(!item||!confirm("Revoke "+(address===v2?"V2":"Next")+" grant #"+item.id+" for "+item.reader+"?")){setMsg("Cancelled.");return}
       tx=await s.wallet.writeContract({...base,account,functionName:"revoke",args:[item.id]});
     }
     setHash(tx);setMsg("Waiting for confirmation…");
     const receipt=await c.waitForTransactionReceipt({hash:tx});
     if(receipt.status!=="success")throw new WalletNotice("Permission change reverted.");
     const event=parseEventLogs({abi,logs:receipt.logs,eventName:"Granted"}).find(e=>eq(e.address,address));
     if(event&&label) preference(labelKey(event.args.id),label);
     select([]);turn(0);setRevision(v=>v+1);setMsg(event?"Grant confirmed.":"Access revoked.");
     log(event?"Access granted":"Access revoked",event?.args.id??item?.id);
   }catch(e){log(action+" unsuccessful",item?.id);setMsg(notice(e))}
   finally{setBusy(false);lock(false)}
 }

 const navigate=(n:number)=>{clear();turn(n);setRows([]);setGrants([]);select([]);setMsg("Reading permissions…")};
 return <section className="lv-panel audit-panel">
   <div className="lv-row"><h2>Auditor access</h2><button className="btn" disabled={busy} onClick={()=>{clear();setRevision(x=>x+1)}}>Refresh grants</button></div>
   <p>{address===v2?"V2":"Next"} · cUSDCMock · Read-only access to specific payments. Existing grants cannot include future payments. Dates use local time.</p>
   {rows.length>0&&<details><summary>Grant access to a settlement</summary>
    <fieldset disabled={busy}>
    <div className="test-grid">
      <label>Auditor address<input value={reader} placeholder="0x…" onChange={e=>setReader(e.target.value.trim())}/></label>
      <label>Label on this device<input value={label} maxLength={60} onChange={e=>setLabel(e.target.value)}/></label>
      <label>Stream number<input inputMode="numeric" value={stream} placeholder="All on page" onChange={e=>{select([]);setStream(e.target.value)}}/></label>
      <button type="button" className="btn" onClick={()=>{const end=new Date(Date.now()+900000);setExpiry(new Date(+end-end.getTimezoneOffset()*60000).toISOString().slice(0,19))}}>15 minutes</button>
      <label>Access expires<input type="datetime-local" step="1" value={expiry} onChange={e=>setExpiry(e.target.value)}/></label>
      <label>Period start<input type="datetime-local" value={from} onChange={e=>{select([]);setFrom(e.target.value)}}/></label>
      <label>Period end<input type="datetime-local" value={to} onChange={e=>{select([]);setTo(e.target.value)}}/></label>
    </div>
    {available.map(p=><label key={String(p.id)}><input type="checkbox" checked={chosen.includes(p.id)} onChange={e=>select(e.target.checked?[...chosen,p.id]:chosen.filter(x=>x!==p.id))}/> Payment #{String(p.id)} · Stream #{String(p.stream)} · {p.refund?"Refund":"Withdrawal"} to {shortAddress(p.payee)} · {date(p.at)}</label>)}
    <p>{picked.length} selected · Only checked payments within the filters will be shared. Blank dates use the earliest and latest selected timestamps.</p>
    <button className="btn btn-primary" disabled={!picked.length} onClick={()=>void run("grant")}>Review grant</button>
    </fieldset></details>}
    <div role="status"><p>{msg} {hash&&<a href={"https://testnet.bscscan.com/tx/"+hash} target="_blank" rel="noreferrer">Receipt ↗</a>}</p></div>
    <details><summary>Access history · this view ({history.length})</summary>
      <p>Last 50 actions for this wallet while this panel is open. Reads in other sessions are outside this log. Grant and revocation dates are recorded onchain.</p>
      {history.map((line,i)=><p key={i}>{line}</p>)}
    </details>
    {!msg&&!grants.length&&<p>No grants for this wallet on this page.</p>}
    {grants.map(g=><div className="lv-notice" key={String(g.id)}>
     <strong>Grant #{String(g.id)} · {preference(labelKey(g.id))||shortAddress(g.reader)} · {g.revoked?"Revoked "+date(g.revoked):current(g,Date.now()/1000)?"Active":"Expired"}</strong>
     <p>From {g.sender} to {g.reader}<br/>Created {date(g.created)} · Expires {date(g.until)}<br/>Period {date(g.since)} – {date(g.through)} · Payment IDs {g.ids.join(", ")}</p>
     {current(g,Date.now()/1000)&&<button className="btn" disabled={busy} onClick={()=>void run(eq(g.sender,account)?"revoke":"read",g)}>{eq(g.sender,account)?"Revoke access":"Reveal report"}</button>}
     {report?.grant===g.id&&<div>{report.records.map((p,i)=><p key={String(p.id)}>Stream #{String(p.stream)} · {date(p.at)} · {p.refund?"Refund":"Withdrawal"} · {formatUnits(report.values[i],6)} cUSDCMock · <a href={"https://testnet.bscscan.com/block/"+p.height} target="_blank" rel="noreferrer">Block {p.height} ↗</a></p>)}
     <strong>Withdrawal subtotal {formatUnits(report.values.reduce((a,b,i)=>report.records[i].refund?a:a+b,0n),6)} cUSDCMock</strong> <button className="btn" onClick={clear}>Hide report</button></div>}
    </div>)}
    {(page>0||more)&&<div className="lv-actions"><button disabled={!page||busy} onClick={()=>navigate(page-1)}>Newer</button>Page {page+1}<button disabled={!more||busy} onClick={()=>navigate(page+1)}>Older</button></div>}
 </section>
}

