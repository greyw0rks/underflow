"use client";
import {DataMode} from "@/components/app/DataMode";

import {notice,WalletNotice,preference,disconnected} from "@/lib/wallet";
import {nextEscrow,versionOf,escrowFor,localId} from "@/lib/deployments";
import Link from "next/link";
import {useEffect,useState,useRef} from "react";
import {ArrowUpRight,ArrowDownLeft,ArrowLeftRight,Wallet,Plus,ShieldCheck,LockKeyhole,RefreshCw,Eye,EyeOff,ExternalLink,ChevronRight,ChevronLeft,Activity,Gauge} from "lucide-react";
import {formatUnits,type Address,type Hex} from "viem";
import {UnderflowLogo} from "@/components/brand/UnderflowLogo";
import {FlowHeaderDecoration,StatusBadge} from "@/components/app/primitives";
import {shortAddress} from "@/lib/format";
import {injected,session,confidential} from "@/lib/wallet";
import {liveAbi,entitlement,timing,type Snapshot} from "@/lib/live";
import "./live.css";
import LiveNav,{WalletChoice} from "@/components/app/LiveNav";

const explorer="https://testnet.bscscan.com/";
const same=(a?:string,b?:string)=>!!a&&!!b&&a.toLowerCase()===b.toLowerCase();
const tokenText=(value:bigint)=>formatUnits(value,6);
const numberText=(value:string)=>BigInt(value).toLocaleString("en-US");
type Totals={paidHandle:Hex;id:string;account:Address;funded:bigint;paid:bigint;balance:bigint};
function AddressLink({address}:{address:Address}){
  return <a className="lv-address" href={explorer+"address/"+address} title={address} target="_blank" rel="noreferrer">{shortAddress(address,6,4)} <ArrowUpRight size={13}/></a>
}

export default function OverviewPage(){
  const [data,setData]=useState<Snapshot>();
  const [page,setPage]=useState(0);
  const [selected,setSelected]=useState("");
  const [account,setAccount]=useState<Address>();
  const [totals,setTotals]=useState<Totals>();
  const [message,setMessage]=useState("");
  const [error,setError]=useState("");
  const [busy,setBusy]=useState(false);
  const [refresh,setRefresh]=useState(0);
  const [reading,setReading]=useState(true);
  const [tick,setTick]=useState(0);
  const [hash,setHash]=useState<Hex>();
  const generation=useRef(0);
  const conceal=()=>{generation.current++;setTotals(undefined)};
  useEffect(()=>{
    let stopped=false,timer=0;
    const controller=new AbortController();
    async function update(){
      if(document.hidden){timer=window.setTimeout(update,5000);return}
      setReading(true);
      try{
        const response=await fetch("/api/live?page="+page,{signal:controller.signal,cache:"no-store"});
        const next=await response.json();
        if(stopped)return;
        if(!response.ok)throw Error(next.error);
        setData(next);setTick(0);setError("");
      }catch{
        if(!stopped)conceal();if(!stopped)setError("Couldn’t refresh BSC data. Any displayed values are from the last confirmed block.");
      }finally{
        if(!stopped){setReading(false);timer=window.setTimeout(update,15000)}
      }
    }
    void update();
    return ()=>{stopped=true;controller.abort();clearTimeout(timer)};
  },[page,refresh]);
  useEffect(()=>{
    const timer=setInterval(()=>setTick(t=>Math.min(20,t+1)),1000);
    const provider=injected();
    if(provider&&!disconnected())void Promise.all([provider.request({method:"eth_accounts"}),provider.request({method:"eth_chainId"})]).then(([accounts,chain])=>{if(accounts.length&&Number(chain)===97&&!disconnected())setAccount(accounts[0])}).catch(()=>{});
    function reset(){conceal();setAccount(undefined);setHash(undefined);setMessage("");setBusy(false)}
    const visibility=()=>{if(document.hidden)conceal();else setRefresh(n=>n+1)};
    provider?.on("accountsChanged",reset);provider?.on("chainChanged",reset);
    document.addEventListener("visibilitychange",visibility);
    return ()=>{clearInterval(timer);provider?.removeListener("accountsChanged",reset);provider?.removeListener("chainChanged",reset);document.removeEventListener("visibilitychange",visibility)};
  },[]);
  useEffect(()=>{
    if(!totals)return;
    const timer=setTimeout(conceal,Number(preference("liveTimeout"))===60?60000:300000);
    return ()=>clearTimeout(timer);
  },[totals]);

  const streams=data?.streams??[];
  const stream=streams.find(s=>s.id===selected)??streams.find(s=>same(account,s.owner)||same(account,s.sender))??streams[0];
  const now=(data?.timestamp??0)+(error?0:tick);
  const owner=same(stream?.owner,account);
  const participant=owner||same(stream?.sender,account);
  const state=stream?timing(stream,now):null;
  const visible=!error&&totals&&participant&&same(totals.account,account)&&totals.id===stream?.id?totals:null;
  const earned=visible&&state?visible.funded*BigInt(state.elapsed)/BigInt(stream.duration):0n;
  const due=visible&&earned>visible.paid?earned-visible.paid:0n;
  const rows=data?.settlements;
  const go=(index:number)=>{conceal();setData(undefined);setSelected("");setPage(index)};
  async function action(kind:"connect"|"reveal"|"withdraw"){
    if(busy)return;const epoch=generation.current;
    setBusy(true);setMessage("");setHash(undefined);
    try{
      const s=await session();
      const {account:user,wallet,client}=s;
      if(kind==="connect"){disconnected(false);conceal();setAccount(user);setSelected("");return}
      if(!same(user,account)||!stream||!data||!participant)throw new WalletNotice("Reconnect the wallet that owns or sent this stream.");
      const address=escrowFor(BigInt(stream.id));
      if(!same(data.escrow,nextEscrow)||!same(data.token,process.env.NEXT_PUBLIC_ERC7984_ADDRESS))throw new WalletNotice("Unexpected contract configuration.");
      const base={address,abi:liveAbi} as const;
      const id=localId(BigInt(stream.id));
      const [current,row,asset,block]=await Promise.all([
        client.readContract({...base,functionName:"ownerOf",args:[id]}),
        client.readContract({...base,functionName:"streams",args:[id]}),
        client.readContract({...base,functionName:"asset"}),client.getBlock()
      ]);
      if(!same(asset,data.token)||!same(current,stream.owner)||!same(row[0],stream.sender))throw new WalletNotice("Stream changed. Refresh before continuing.");
      if(kind==="withdraw"){
        if(!same(current,user)||!visible||epoch!==generation.current||row[7]!==visible.paidHandle||!entitlement(visible.funded,visible.paid,row[1],row[2],row[3],row[4],block.timestamp).due)throw new WalletNotice("Reveal your current earnings before withdrawing.");
        if(!confirm("Withdraw all earned cUSDCMock from stream #"+stream.id+" to "+user+"?"))return;
        const tx=await wallet.writeContract({...base,account:user,functionName:"withdraw",args:[id]});
        conceal();setHash(tx);setMessage("Waiting for confirmation…");
        const receipt=await client.waitForTransactionReceipt({hash:tx});
        if(receipt.status!=="success")throw new WalletNotice("Withdrawal reverted.");
        setRefresh(n=>n+1);setMessage("Withdrawal confirmed. Reveal again to check the amount. Goldsky may take a moment to index it.");return;
      }
      setMessage("Preparing an encrypted read. Sign the one-day permit in your wallet.");
      const fhe=await confidential(s);
      const transportKeyPair=await fhe.generateTransportKeyPair();
      const balanceHandle=await client.readContract({address:asset,abi:liveAbi,functionName:"confidentialBalanceOf",args:[user]});
      const signedPermit=await fhe.signDecryptionPermit({contractAddresses:[address,asset],signer:wallet,signerAddress:user,transportKeyPair,startTimestamp:Number(block.timestamp)-60,durationSeconds:86400});
      
      setMessage("Reading the encrypted amounts…");
      const decrypt=async(encryptedValue:Hex,contractAddress:Address)=>{
        const decoded=await fhe.decryptValue({encryptedValue,contractAddress,transportKeyPair,signedPermit});
        return BigInt(decoded.value)
      };
      const [funded,paid,balance]=await Promise.all([decrypt(row[6],address),decrypt(row[7],address),BigInt(balanceHandle)===0n?0n:decrypt(balanceHandle,asset)]);
      const [latest]=await wallet.getAddresses();
      if(!same(user,latest)||!same(current,await client.readContract({...base,functionName:"ownerOf",args:[id]}))||await client.getChainId()!==97||generation.current!==epoch||document.hidden)throw new WalletNotice("Wallet or tab changed. Reveal again.");
      setTotals({paidHandle:row[7],id:stream.id,account:user,funded,paid,balance});setMessage("");
    }catch(e){conceal();setMessage(notice(e))}
    finally{setBusy(false)}
  }
  return <div className="app-root lv">
    <div className="app-backdrop-grid"/>
    <header className="lv-top">
      <Link href="/"><UnderflowLogo variant="dark" size="sm"/></Link>
      <LiveNav/>
      <WalletChoice connected={!!account} busy={busy}><button disabled={busy} onClick={()=>{if(account){disconnected(true);conceal();setAccount(undefined);setMessage("");setHash(undefined)}else void action("connect")}} title={account?"Disconnect from this view":"Connect your test wallet"}><Wallet/>{account?shortAddress(account):"Connect wallet"}</button></WalletChoice>
    </header>
    <main id="overview">
        <DataMode />
      <div className="lv-heading">
        <div><div className="lv-kicker"><i/>BSC TESTNET · CHAIN 97</div><h1>Stream overview<span>.</span></h1></div>
        <div className="lv-actions">
          <button aria-label="Refresh chain data" disabled={reading} onClick={()=>setRefresh(n=>n+1)}><RefreshCw className={reading?"spin":""}/></button>
          <Link href="/app/milestones">Milestone vault</Link>
          <Link href="/app/assets">Test tokens</Link>
          <Link className="lv-primary" href="/app/streams/new"><Plus/>Create stream</Link>
        </div>
      </div>
      {(message||error||hash)&&<div role="status" className="lv-notice">{error||message} {hash&&<a href={explorer+"tx/"+hash} target="_blank" rel="noreferrer">View receipt ↗</a>}</div>}
      <div className="lv-grid">
        <section className="lv-hero">
          <FlowHeaderDecoration/>
          <div className="lv-row"><span className="lv-kicker">{stream?"STREAM #"+stream.id:"STREAM"} · WITHDRAWABLE</span><LockKeyhole size={17}/></div>
          <div className="lv-cash">{visible?tokenText(due):"••••••"} <small>cUSDCMock</small></div>
          <p>{!account?"Connect a participant wallet to reveal amounts.":!participant?"Only the sender and current owner can reveal this stream.":visible?"Estimated from the last block and elapsed time.":"Financial amounts are encrypted."}</p>
          <div className="lv-actions">
            <button className="lv-primary" disabled={!visible&&(busy||!!error||!!account&&!participant)} onClick={()=>visible?conceal():void action(account?"reveal":"connect")}>{visible?<EyeOff/>:<Eye/>}{visible?"Hide values":account?"Reveal amounts":"Connect to reveal"}</button>
            {owner&&<button disabled={busy||!visible||!due||!!error} onClick={()=>void action("withdraw")}><ArrowDownLeft/>Withdraw</button>}
          </div>
          <div className="lv-metrics">{[["Funded",visible?.funded],["Withdrawn",visible?.paid],["Wallet balance",visible?.balance]].map(([label,value])=><div key={String(label)}><small>{label}</small><strong>{typeof value==="bigint"?tokenText(value):"••••••"}</strong></div>)}</div>
        </section>
        <section className="lv-paper">
          <div className="lv-row"><span className="lv-kicker">STREAM PROGRESS</span>{state&&<StatusBadge status={state.status}/>}</div>
          {stream&&state?<><div className="lv-percent">{Math.floor(state.percent)}<small>%</small></div>
          <div className="lv-track"><div style={{width:state.percent+"%"}}/></div>
          <div className="lv-row"><span>Sender</span><AddressLink address={stream.sender}/></div>
          <div className="lv-row"><span>Current owner</span><AddressLink address={stream.owner}/></div>
          <div className="lv-row"><span>Elapsed</span><b>{state.elapsed.toLocaleString("en-US")} / {stream.duration.toLocaleString("en-US")} s</b></div>
          <Link className="lv-manage" href={"/app/streams/"+stream.id}>Manage stream #{stream.id} <ArrowUpRight/></Link></>:<p>{error?"Snapshot unavailable":data?"No streams created.":"Reading the escrow…"}</p>}
        </section>
      </div>
      <section id="streams" className="lv-panel">
        <div className="lv-row"><h2>Onchain streams <small>{data?numberText(data.count):"…"}</small></h2><span className="lv-sub">{data?"Block "+numberText(data.block):"BSC testnet"}</span></div>
        <p>Public agreements on this escrow. Select a stream to inspect its progress.</p>
        {streams.map(item=>{
          const info=timing(item,now);
          return <button disabled={busy} key={item.id} aria-pressed={stream?.id===item.id} className="lv-item" onClick={()=>{if(stream?.id!==item.id){conceal();setSelected(item.id);setMessage("");setHash(undefined)}document.getElementById("overview")?.scrollIntoView()}}>
            <strong>#{item.id} · {versionOf(BigInt(item.id))}</strong><span>{same(account,item.sender)?"You":shortAddress(item.sender)} → {same(account,item.owner)?"You":shortAddress(item.owner)}</span>
            <span>{new Date(item.start*1000).toLocaleString("en-GB",{timeZone:"UTC",dateStyle:"medium",timeStyle:"short"})} UTC</span>
            <StatusBadge status={info.status}/><ChevronRight size={17}/>
          </button>
        })}
        {data&&BigInt(data.count)>12n&&<div className="lv-actions"><button disabled={!page||busy} onClick={()=>go(page-1)}><ChevronLeft/>Newer</button><button disabled={BigInt(data.count)<=BigInt((page+1)*12)||busy} onClick={()=>go(page+1)}>Older<ChevronRight/></button></div>}
      </section>
      <section id="settlements" className="lv-panel">
        <div className="lv-row"><h2>Recent settlements</h2><span className="lv-sub"><ShieldCheck size={16}/> Goldsky</span></div>
        <p>{rows===null?"Index unavailable. Check again shortly.":!rows?"Checking indexed transfers…":!rows.length?"No indexed withdrawals or refunds matched yet.":"Token transfers matched to escrow events in the same BSC receipt."}</p>
        {rows?.map(row=><a key={row.hash+row.log} className="lv-item" href={explorer+"tx/"+row.hash} target="_blank" rel="noreferrer"><strong>#{row.id}</strong><span>{row.kind==="refund"?"Refund":"Withdrawal"} · {shortAddress(row.beneficiary)}</span><span>Block {numberText(row.block)}</span><span className="lv-match">Matched</span><ExternalLink size={15}/></a>)}
      </section>
      <footer><span>Experimental · Test tokens only</span>{data&&<AddressLink address={data.escrow}/>}<Link href="/app/demo">Open simulated dashboard ↗</Link></footer>
    </main>
  </div>
}
