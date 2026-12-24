"use client";

import {useEffect,useRef,useState} from "react";
import {formatUnits,parseAbi,parseEventLogs,type Address} from "viem";
import {cash,launch} from "@/lib/launch";
import {session,confidential,preference} from "@/lib/wallet";
import {shortAddress} from "@/lib/format";
import type {Feed,Activity} from "@/lib/launch-receipts";

const transfer=parseAbi(["event ConfidentialTransfer(address indexed from,address indexed to,bytes32 indexed amount)"]);
export function LaunchActivity({receipt,account,busy}:{receipt?:string;account?:Address;busy:boolean}){
 const [privateRow,reveal]=useState<{key:string;value:string}>();
 const [pending,setPending]=useState(false);
 const [note,setNote]=useState("");
 const epoch=useRef(0);
 const hide=()=>{epoch.current++;reveal(undefined);setNote("")};
 useEffect(()=>{
   const mask=()=>{if(document.hidden)hide()};
   document.addEventListener("visibilitychange",mask);
   return ()=>{epoch.current++;document.removeEventListener("visibilitychange",mask)};
 },[]);
 useEffect(()=>{
   if(!privateRow)return;
   const timer=setTimeout(hide,preference("liveTimeout")==="60"?60000:300000);
   return ()=>clearTimeout(timer);
 },[privateRow]);
 async function inspect(row:Activity){
   hide();const start=epoch.current;setPending(true);
   try{
     const s=await session();
     const asset=row.asset==="NOVA"?launch:cash;
     if(s.account!==account||account!==row.wallet)throw Error();
     const tx=await s.client.getTransactionReceipt({hash:row.hash});
     const event=parseEventLogs({abi:transfer,logs:tx.logs}).find(l=>l.logIndex===row.log&&l.address.toLowerCase()===asset.toLowerCase());
     const incoming=row.kind==="Contribution";
     if(!event||tx.status!=="success"||String(tx.blockNumber)!==row.block||
       event.args.from!==(incoming?account:launch)||event.args.to!==(incoming?launch:account))throw Error();
     const fhe=await confidential(s);
     const transportKeyPair=await fhe.generateTransportKeyPair();
     const block=await s.client.getBlock();
     setNote("Sign a one-day permit for "+row.asset+" to verify the transfer.");
     const signedPermit=await fhe.signDecryptionPermit({contractAddresses:[asset],signer:s.wallet,signerAddress:account,transportKeyPair,startTimestamp:Number(block.timestamp)-30,durationSeconds:86400});
     const result=await fhe.decryptValue({encryptedValue:event.args.amount,contractAddress:asset,transportKeyPair,signedPermit});
     if((await s.wallet.getAddresses())[0]!==account||await s.client.getChainId()!==97||start!==epoch.current||document.hidden)throw Error();
     reveal({key:row.hash+row.log,value:formatUnits(BigInt(result.value),6)+" "+row.asset});
     setNote("Private amount from the verified transfer.");
   }catch{if(start===epoch.current)setNote("Transfer unavailable. Check your wallet and decryption permissions.")}
   finally{setPending(false)}
 }
 const [page,setPage]=useState(0);
 const [tx,setTx]=useState("");
 const [feed,setFeed]=useState<Feed>();
 const [failed,fail]=useState(false);
 const [version,refresh]=useState(0);
 useEffect(()=>{
   let active=true;
   const controller=new AbortController();
   hide();setFeed(undefined);fail(false);
   async function load(){
     try{
       const response=await fetch("/api/launch/activity?page="+page+(tx?"&tx="+tx:""),{signal:controller.signal,cache:"no-store"});
       if(!response.ok)throw Error();
       const data:Feed=await response.json();
       if(active)setFeed(data);
     }catch{if(active)fail(true)}
   }
   void load();
   return ()=>{active=false;controller.abort()};
 },[page,tx,version]);
 function filter(value:string){setPage(0);setTx(value);refresh(v=>v+1)}
 return <section className="lv-panel" id="launch-activity">
   <div className="lv-row">
     <h2>Goldsky · Launch transfers</h2>
     <div className="lv-actions"><button onClick={()=>refresh(v=>v+1)}>Refresh index</button></div>
   </div>
   <p>All rounds · Matched to BSC receipts after two confirmations. A transfer can settle at zero. Connect the participating wallet to reveal individual payments. Claims and proof requests do not move tokens.</p>
   <form className="receipt-search" onSubmit={e=>{e.preventDefault();filter(String(new FormData(e.currentTarget).get("hash")).trim())}}>
    <input key={tx} type="search" aria-label="Launch transaction hash" name="hash" placeholder="Find a transfer by transaction hash" defaultValue={tx} required pattern="0x[a-fA-F0-9]{64}" maxLength={66}/>
    <div className="lv-actions">
     <button type="submit">Find transfer</button>
     {receipt&&receipt!==tx&&<button type="button" onClick={()=>filter(receipt)}>Last receipt</button>}
     {tx&&<button type="button" onClick={()=>filter("")}>All transfers</button>}
    </div>
   </form>
   <div role="status">
    {note&&<p>{note}</p>}
    {failed?<p>Index unavailable. Retry shortly.</p>:!feed?<p>Checking indexed transfers…</p>:<>
      {feed.unverified>0&&<p>{feed.unverified} records could not be matched and are omitted. Refresh to retry.</p>}
      {!feed.items.length&&<p>No matched transfers yet. Recent receipts may still be indexing.</p>}
      {feed.items.map(row=><div className="launch-transfer" key={row.hash+row.log}>
        <a href={"/app/launch?id="+row.id}>Round #{row.id}</a>
        <strong>{row.kind}</strong><span>{row.asset}</span>
        <a href={"https://testnet.bscscan.com/address/"+row.wallet} title={row.wallet} target="_blank" rel="noreferrer">{shortAddress(row.wallet)}</a>
        <a href={"https://testnet.bscscan.com/tx/"+row.hash+"#eventlog"} title={row.hash} target="_blank" rel="noreferrer">Block {row.block} ↗</a>
        {account===row.wallet&&row.kind!=="Inventory funded"&&<div className="lv-actions">
         {privateRow?.key===row.hash+row.log?<><b>{privateRow.value}</b><button onClick={hide}>Hide transfer</button></>:
           <button disabled={busy||pending} onClick={()=>void inspect(row)}>Reveal transfer</button>}
        </div>}
      </div>)}
    </>}
   </div>
   {(page>0||feed?.more)&&<div className="lv-actions"><button disabled={!page} onClick={()=>setPage(page-1)}>Newer</button> Page {page+1} <button disabled={!feed?.more} onClick={()=>setPage(page+1)}>Older</button></div>}
 </section>
}
