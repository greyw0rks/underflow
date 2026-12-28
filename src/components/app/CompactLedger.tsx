"use client";
import {useEffect,useRef,useState} from "react";
import Link from "next/link";
import {formatUnits,parseAbi,type Address,type Hex} from "viem";
import {escrowFor,publicId} from "@/lib/deployments";
import {session,confidential,notice,WalletNotice} from "@/lib/wallet";
import {timing,type Snapshot} from "@/lib/live";
import {shortAddress} from "@/lib/format";

const base={abi:parseAbi([
 "function streams(uint256) view returns(address,uint64,uint64,uint64,uint64,uint8,bytes32,bytes32)",
 "function payments(uint256) view returns(uint256,uint64,uint64,bool,address,bytes32)"
])} as const;
type Row=NonNullable<Snapshot["settlements"]>[number];
const same=(a:Address,b?:Address)=>a.toLowerCase()===b?.toLowerCase();
const key=(r:Row)=>r.hash+"-"+r.log;

export function CompactLedger({data,account,timeout}:{data:Snapshot;account?:Address;timeout:number}){
 const [values,show]=useState<Map<string,bigint>>(),[busy,setBusy]=useState(false);
 const [message,say]=useState(""),[focus,choose]=useState<Row>();
 const dialog=useRef<HTMLDialogElement>(null),epoch=useRef(0);
 const rows=data.settlements??[];
 const eligible=rows.filter(r=>r.kind==="withdrawal"&&r.payment&&BigInt(r.id)>2n);
 const streams=data.streams.filter(s=>same(s.sender,account)||same(s.owner,account));
 const hide=()=>{epoch.current++;show(undefined);say("")};
 useEffect(()=>{
  const mask=()=>{if(document.hidden)hide()};
  document.addEventListener("visibilitychange",mask);
  return ()=>{epoch.current++;document.removeEventListener("visibilitychange",mask)};
 },[]);
 useEffect(()=>{if(values){const t=setTimeout(hide,timeout*1000);return ()=>clearTimeout(t)}},[values,timeout]);
 async function reveal(){
  hide();const version=epoch.current;setBusy(true);
  try{
   const s=await session();
   if(!same(s.account,account)||await s.client.getChainId()!==97)throw new WalletNotice("Reconnect the sender on BSC testnet.");
   const verified=new Map<Hex,Row>();
   for(const r of eligible){
    const address=escrowFor(BigInt(r.id));
    const [stream,,height,refund,payee,handle]=await s.client.readContract({...base,address,functionName:"payments",args:[BigInt(r.payment!)]});
    if(refund||String(publicId(stream,address))!==r.id||String(height)!==r.block||payee.toLowerCase()!==r.beneficiary.toLowerCase()||BigInt(handle)===0n)continue;
    const [sender]=await s.client.readContract({...base,address,functionName:"streams",args:[stream]});
    if(same(sender,account))verified.set(handle,r);
   }
   if(!verified.size)throw new WalletNotice("No matched Next or V2 withdrawals for this sender in this batch.");
   if(epoch.current!==version)return;
   say("Sign a one-day permit to read your settlement amounts.");
   const fhe=await confidential(s);
   const transportKeyPair=await fhe.generateTransportKeyPair();
   const signedPermit=await fhe.signDecryptionPermit({contractAddresses:Array.from(new Set(Array.from(verified.values(),r=>escrowFor(BigInt(r.id))))),signer:s.wallet,signerAddress:s.account,transportKeyPair,startTimestamp:Number((await s.client.getBlock()).timestamp)-30,durationSeconds:86400});
   const result=new Map<string,bigint>();
   for(const [handle,r] of verified){
    if(epoch.current!==version)return;
    const decrypted=await fhe.decryptValue({encryptedValue:handle,contractAddress:escrowFor(BigInt(r.id)),transportKeyPair,signedPermit});
    result.set(key(r),BigInt(decrypted.value));
   }
   if(!same((await s.wallet.getAddresses())[0],account)||await s.client.getChainId()!==97)throw new WalletNotice("Wallet changed. Reconnect to reveal.");
   if(version===epoch.current&&!document.hidden){show(result);say("Only your verified Next or V2 withdrawals in this batch are included.")}
  }catch(e){if(version===epoch.current)say(notice(e))}
  finally{setBusy(false)}
 }
 const amount=(r:Row)=>values?.has(key(r))?formatUnits(values.get(key(r))!,6)+" cUSDCMock":"Encrypted";
 return <>
 <div className="lv-grid"><section className="lv-hero">
  <div className="lv-kicker">Settled · cUSDCMock / Sender</div>
  <div className="lv-cash">{values?formatUnits([...values.values()].reduce((a,b)=>a+b,0n),6):"••••••"}</div>
  <p>{values?values.size+" verified withdrawals":account?"Only matched Next or V2 withdrawals sent by this wallet qualify.":"Connect the sender wallet to reveal matched withdrawals."}</p>
  <div className="lv-actions"><button className="lv-primary" disabled={busy||!account||!eligible.length} onClick={values?hide:reveal}>{busy?"Checking…":values?"Hide totals":"Reveal settled total"}</button></div>
  <p role="status">{message}</p>
 </section><section className="lv-paper"><div className="lv-kicker">Goldsky · Latest batch</div>
 <div className="lv-percent">{data.settlements?rows.length:"—"} <small>matched</small></div>
 <p>{data.settlements?data.unverified+" unverified"+(rows.length?" · Latest match at block "+rows[0].block:""):"Index unavailable"}</p>
 <p>{account?streams.filter(s=>timing(s,data.timestamp).status==="active").length+" active streams in your latest page":"Connect to check your active streams"}</p>
 <Link className="lv-manage" href="/app/launch#launch-activity">Launch activity ↗</Link><Link href="/app/settings" className="lv-manage">Reporting permissions ↗</Link></section></div>
 <section className="lv-panel cl-panel"><span>Payments</span>
 <div className="lv-row"><h2>Settlement ledger</h2><Link href="/app/activity">All activity ↗</Link></div>
 <p>Latest indexed transfers checked against BSC. Refunds, legacy and restricted entries stay outside the total.</p>
 {rows.map(r=><button className="lv-item" key={key(r)} onClick={()=>{choose(r);dialog.current?.showModal()}}>
 <strong>{r.payment?r.version+" payment #"+r.payment:"Legacy #"+r.id}</strong><span>{r.kind} · {shortAddress(r.beneficiary)}</span><span>{amount(r)}</span><span>Details ↗</span></button>)}
 {!rows.length&&<p>No confirmed matches available.</p>}
 <dialog className="cl-drawer" ref={dialog}>
 <div className="lv-row"><h2>Payment details</h2><button className="btn" onClick={()=>dialog.current?.close()}>Close</button></div>
 {focus&&<><h3>{focus.kind} · {amount(focus)}</h3><p>Beneficiary</p>{focus.beneficiary}
 <p>Goldsky match · Chain 97</p>Block {focus.block} / Log {focus.log}
 <p>Transaction</p>{focus.hash}
 <div className="lv-actions"><Link href={"/app/streams/"+focus.id}>Stream #{focus.id}</Link><a href={"https://testnet.bscscan.com/tx/"+focus.hash} target="_blank" rel="noreferrer">Verify on BscScan ↗</a></div></>}
 </dialog></section></>
}
