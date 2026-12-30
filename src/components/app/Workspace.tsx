"use client";
import {useDraft} from "./DraftBox";
import {payroll as validatePayroll} from "../../../sdk/index";
import {reconcileProgram} from "@/lib/program";
import {DataMode} from "@/components/app/DataMode";

import {notice,WalletNotice,preference,disconnected} from "@/lib/wallet";
import { useEffect, useState } from "react";
import {legacy,v2,nextEscrow,versionOf,escrowFor,localId,publicId} from "@/lib/deployments";
import {CompactLedger} from "./CompactLedger";
import {Audit} from "./Audit";
import {Unwrap} from "./Unwrap";
import Link from "next/link";
import { formatUnits, isAddress,
  parseAbi, parseUnits, zeroAddress, type Address, type Hex } from "viem";
import {injected,session,confidential} from "@/lib/wallet";
import { UnderflowLogo } from "@/components/brand/UnderflowLogo";
import { shortAddress } from "@/lib/format";
import "@/app/testnet/testnet.css";
import "@/app/app/live.css";
import {useRef} from "react";
import {useParams} from "next/navigation";
import {timing,entitlement,type Snapshot} from "@/lib/live";
import {StatusBadge} from "@/components/app/primitives";
import {PaymentGate} from "./PaymentGate";
import {WalletCheck} from "./WalletCheck";
import Programs from "./Programs";
import type {Program} from "../../../sdk/schedules";
import {Contacts,Queue,Timeline,type Entry} from "./FundingPlan";
import LiveNav,{WalletChoice} from "./LiveNav";
import {createPublicClient,custom} from "viem";
import {bscTestnet} from "viem/chains";

function localEnd(start:string,minutes:number){
 const d=new Date(Date.parse(start)+minutes*60000);
 return Number.isFinite(+d)?new Date(+d-d.getTimezoneOffset()*60000).toISOString().slice(0,16):"";
}
const escrow = nextEscrow;
const token = "0xbD875FBC6048461f703691793049Da082CeF9e78";
const standard = "0xF468c93b4F9c5Fc72698d0674B7C5c61ceD124DC";
const delegate = process.env.NEXT_PUBLIC_GOLDSKY_DELEGATE;
const acl = "0x9Adac873Ae2f737AF011f0778305Cff0B220ac36";
const abi = parseAbi([
  "function getUserDecryptionDelegationExpirationDate(address,address,address) view returns(uint64)",
  "function delegateForUserDecryption(address,address,uint64)",
  "function revokeDelegationForUserDecryption(address,address)",
  "function balanceOf(address) view returns(uint256)",
  "function allowance(address,address) view returns(uint256)",
  "function isOperator(address,address) view returns(bool)",
  "function confidentialBalanceOf(address) view returns(bytes32)",
  "function mint(address,uint256)",
  "function approve(address,uint256) returns (bool)",
  "function wrap(address,uint256)",
  "function underlying() view returns (address)",
  "function asset() view returns (address)",
  "function setOperator(address,uint48)",
  "function open(address,uint64,uint64,uint8,bytes32,bytes) returns (uint256)",
  "function pause(uint256,bool)",
  "function cancel(uint256)",
  "function refunded(uint256) view returns(bytes32)",
  "function retryRefund(uint256)",
  "function withdraw(uint256)",
  "function withdrawPartial(uint256,bytes32,bytes)",
  "function safeTransferFrom(address,address,uint256)",
  "function ownerOf(uint256) view returns (address)",
  "function streams(uint256) view returns (address,uint64,uint64,uint64,uint64,uint8,bytes32,bytes32)",
  "event Opened(uint256 indexed id,address indexed sender,address indexed owner)"
]);
type AssetAction = "Mint USDCMock" | "Approve USDCMock" | "Wrap USDCMock";
type Action = "Check opening" | "Retry refund" | "Revoke V2 operator" | "Reveal balance" | "Reveal portfolio" | "Revoke operator" | AssetAction | "Delegate for one hour" | "Revoke delegation" | "Connect wallet" | "Authorize escrow" | "Create stream" | "Reveal totals" |
  "Withdraw earned" | "Pause" | "Resume" | "Cancel stream" | "Transfer NFT" | "Check index";
export default function Workspace({mode,vesting=false,payroll=false,program}:{mode:string;program?:Program;vesting?:boolean;payroll?:boolean}){
  const title=program==="grants"?"Grants":program==="recurring"?"Recurring payroll":program==="batch"?"Batch payments":undefined;
  const [checkingWallet,setCheckingWallet]=useState(true);
  const [wrongNetwork,wrong]=useState(false);
  const [account,setAccount]=useState<Address>();
  const [message,setMessage]=useState("Connect a wallet to check the network.");
  const [settlement,setSettlement]=useState(false);
  const [hash,setHash]=useState<Hex>();
  const [id,setId]=useState("");
  const [newOwner,setNewOwner]=useState("");
  const [draftRecipient,setRecipient]=useState("");
  const [draftAmount,setAmount]=useState("");
  const [rows,setRows]=useState<Entry[]>([]);
  const next=rows.find(row=>!row.id);
  const recipient=payroll?next?.recipient??"":draftRecipient;
  const amount=payroll?next?.amount??"":draftAmount;
  const [uncertain,mark]=useState(false);
  const [advanced,expand]=useState(false);
  const started=uncertain||rows.some(r=>r.hash);
  const [minutes,setMinutes]=useState(vesting?"259200":payroll?"43200":"60");
  const [start,setStart]=useState("");
  const [flags,setFlags]=useState(vesting?0:3);
  const [busy,setBusy]=useState(false);
  function record(items=rows,unknown=uncertain){
    return {rows:items,minutes,start,flags,unknown,utc:start?Date.parse(start):0};
  }
  const vault=useDraft(account,"payroll",()=>{
    if(!rows.length||draftAmount||draftRecipient)throw Error("Finish adding recipients first.");
    if(start&&!Number.isFinite(Date.parse(start)))throw Error("Check the date.");
    return record();
  },data=>{
    if(!account||!Array.isArray(data.rows)||typeof data.start!=="string"||data.utc!==(data.start?Date.parse(data.start):0)||typeof data.minutes!=="string"||!Number.isSafeInteger(+data.minutes)||+data.minutes<1||+data.minutes>52560000||!Number.isInteger(data.flags)||data.flags<0||data.flags>7||typeof data.unknown!=="boolean")throw Error("Invalid draft or changed time zone.");
    validatePayroll(data.rows,account,[legacy,v2,nextEscrow,token,standard,acl]);
    let waiting=false;
    const seen=new Set<string>();
    for(const r of data.rows){
      if(typeof r.amount!=="string"||r.hash!==undefined&&(waiting||typeof r.hash!=="string"||!/^0x[a-f0-9]{64}$/i.test(r.hash)||seen.has(r.hash.toLowerCase()))||r.id!==undefined&&(!r.hash||typeof r.id!=="string"||!/^\d{1,36}$/.test(r.id)))throw Error("Invalid payment history.");
      if(r.hash)seen.add(r.hash.toLowerCase());
      if(!r.id)waiting=true;
    }
    if(data.unknown&&(!waiting||data.rows.find(r=>!r.id)?.hash))throw Error("Invalid pending state.");
    setRows(data.rows);setMinutes(data.minutes);setFlags(data.flags);setStart(data.start);mark(data.unknown);setAmount("");setRecipient("");setHash(undefined);
  });
  async function recover(){
    if(!next||!account)return;
    const value=prompt("Paste the BSC testnet transaction hash. Leave blank only if you verified no transaction was submitted.");
    if(value===null)return;
    if(!value&&!confirm("Only retry after confirming no payment was sent or pending. Clear the interruption marker?"))return;
    if(value&&(!/^0x[a-f0-9]{64}$/i.test(value)||rows.some(r=>r.hash?.toLowerCase()===value.toLowerCase()))){setMessage("Use a valid, unused transaction hash.");return}
    setBusy(true);
    try{
      const items=rows.map(r=>r===next?{...r,hash:value||undefined}:r);
      if(value)await reconcileProgram(account,[{recipient:next.recipient,amount:next.amount,start:start?Date.parse(start)/1000:0,seconds:+minutes*60,period:1,flags}],{kind:"single",size:1,ref:value});
      await vault.checkpoint(record(items,false));setRows(items);mark(false);setMessage(value?"Receipt matched. Check opening to complete this row.":"Check wallet history before signing.");
    }catch(e){setMessage(notice(e))}finally{setBusy(false)}
  }
  const configured=!!escrow && isAddress(escrow) && escrow !== zeroAddress;
  const routeId=useParams<{id?:string}>()?.id;
  const detail=mode==="Stream details",all=mode==="Testnet streams",insights=mode==="Insights",activity=mode==="Activity";
  const [data,setData]=useState<Snapshot>();
  const [problem,setProblem]=useState("");
  const [page,setPage]=useState(0);
  const [refresh,update]=useState(0);
  const [filter,setFilter]=useState("");
  const [scope,setScope]=useState("All");
  const [unitsInput,setUnitsInput]=useState("100");
  const [access,setAccess]=useState("");
  const [info,setInfo]=useState("");
  const [limit,setLimit]=useState("");
  const [available,setAvailable]=useState(0n);
  const paidHandle=useRef<Hex|undefined>(undefined);
  const [refundCheck,setRefundCheck]=useState<{id:string;handle:Hex}>();
  const [claim,setClaim]=useState<string>();
  const [secret,setSecret]=useState("");
  const [timeout,setTimeoutSeconds]=useState(300);
  const generation=useRef(0);
  const conceal=()=>{generation.current++;setRefundCheck(undefined);paidHandle.current=undefined;setSecret("");setClaim(undefined);setAvailable(0n);setLimit("")};
  const same=(a?:string,b?:string)=>!!a&&!!b&&a.toLowerCase()===b.toLowerCase();
  const reload=()=>{conceal();update(n=>n+1)};
  useEffect(()=>{
    if(detail)setId(routeId??"");
    setTimeoutSeconds(preference("liveTimeout")==="60"?60:300);
    const tab=new URLSearchParams(location.search).get("tab");
    if(tab==="incoming"||tab==="outgoing")setScope(tab==="incoming"?"Incoming":"Outgoing");
    const hide=()=>{if(document.hidden)conceal()};
    document.addEventListener("visibilitychange",hide);
    return ()=>document.removeEventListener("visibilitychange",hide);
  },[detail,routeId]);
  useEffect(()=>{
    if(!secret)return;
    const timer=setTimeout(conceal,timeout*1000);
    return ()=>clearTimeout(timer);
  },[secret,timeout]);
  useEffect(()=>{
    let active=true,timer=0;
    let owners: string | undefined;
    conceal();
    setData(undefined);setProblem("");
    async function load(){
      if(document.hidden){timer=window.setTimeout(load,30000);return}
      try{
        const response=await fetch("/api/live?page="+page+(detail?"&id="+encodeURIComponent(routeId??""):"")+(activity?"&activity=1":""),{cache:"no-store"});
        const snapshot=await response.json();
        if(!active)return;
        if(!response.ok)throw Error(snapshot.error);
        const nextOwners=JSON.stringify((snapshot as Snapshot).streams.map(row=>[row.id,row.owner]));
        if(owners!==undefined && owners!==nextOwners)conceal();
        owners=nextOwners;
        setData(snapshot);setProblem("");
      }catch(e){if(active){conceal();setProblem(e instanceof Error?e.message:"Network unavailable");setData(undefined)}}
      finally{if(active)timer=window.setTimeout(load,30000)}
    }
    void load();
    return ()=>{active=false;generation.current++;clearTimeout(timer)};
  },[detail,routeId,activity,page,refresh]);
  const current=detail?data?.streams[0]:undefined;
  const status=current&&data?timing(current,data.timestamp):undefined;
  const selected=(data?.streams??[]).filter(row=>{
    const state=timing(row,data!.timestamp).status;
    return [row.sender,row.owner,"#"+row.id,state].join(" ").toLowerCase().includes(filter.trim().toLowerCase())&&
      (scope==="All"||scope==="Incoming"&&same(account,row.owner)||scope==="Outgoing"&&same(account,row.sender)||scope===state);
  });
  const payments=(data?.settlements??[]).filter(row=>[row.kind,row.beneficiary,row.hash,"#"+row.id].join(" ").toLowerCase().includes(filter.toLowerCase()));
  useEffect(()=>{
    const provider=injected();
    setInfo("");setAccess("");
    if(!account||!provider||!escrow||!isAddress(escrow))return;
    let active=true;
    const client=createPublicClient({chain:bscTestnet,transport:custom(provider)});
    if(delegate&&isAddress(delegate)&&(mode==="Settings"||all)){
      client.readContract({address:acl,abi,functionName:"getUserDecryptionDelegationExpirationDate",args:[account,delegate,token]})
        .then(end=>{if(active)setAccess(Number(end)*1000>Date.now()?"Active until "+new Date(Number(end)*1000).toLocaleString():"Inactive")})
        .catch(()=>{if(active)setAccess("Status unavailable")});
    }
    const base={address:standard,abi} as const;
    Promise.all([
      client.getBalance({address:account}),
      client.readContract({...base,functionName:"balanceOf",args:[account]}),
      client.readContract({...base,functionName:"allowance",args:[account,token]}),
      client.readContract({...base,address:token,functionName:"isOperator",args:[account,escrow]})
    ]).then(([gas,bal,allow,operator])=>{
      if(active)setInfo(formatUnits(gas,18)+" tBNB   ·   "+formatUnits(bal,6)+" USDCMock   ·   Wrapper allowance "+formatUnits(allow,6)+"   ·   Next escrow "+(operator?"authorized":"inactive"));
    }).catch(()=>{if(active)setInfo("Wallet balance check unavailable. Refresh to retry.")});
    return ()=>{active=false};
  },[account,refresh,mode,all,Math.floor((data?.timestamp??0)/60)]);

  useEffect(()=>{
    const query = new URLSearchParams(window.location.search);
    const selected=query.get("id");
    if(all && selected && /^\d+$/.test(selected)) setId(selected);
    const provider=injected();
    let active=true;
    const finish=()=>{if(active)setCheckingWallet(false);active=false};
    const timeout=setTimeout(finish,4000);
    if(provider)void Promise.all([provider.request({method:"eth_accounts"}),provider.request({method:"eth_chainId"})]).then(([accounts,chain])=>{
      if(active&&!disconnected()&&accounts.length){
        if(Number(chain)===97){wrong(false);setAccount(accounts[0]);setMessage("Connected to BNB Smart Chain testnet.")}
        else {wrong(true);setMessage("Switch to BSC testnet to continue.")}
      }
    }).catch(()=>{}).finally(finish);
    else finish();
    const reset=()=>{setRows([]);setAccount(undefined);setAmount("");setRecipient("");conceal();window.location.reload()};
    provider?.on("disconnect",reset);
    provider?.on("accountsChanged",reset);
    provider?.on("chainChanged",reset);
    return ()=>{active=false;clearTimeout(timeout);provider?.removeListener("disconnect",reset);provider?.removeListener("accountsChanged",reset);provider?.removeListener("chainChanged",reset)};
  },[]);
  useEffect(()=>{
    if(!rows.length)return;
    const warn=(e:BeforeUnloadEvent)=>{e.preventDefault();e.returnValue=true};
    window.addEventListener("beforeunload",warn);
    return ()=>window.removeEventListener("beforeunload",warn);
  },[rows.length]);
  async function run(action:Action){
    conceal();const epoch=generation.current;setBusy(true);setMessage("Checking wallet…");
    if(action!=="Check index"){setHash(undefined);setSettlement(false)}
    try{
      const s=await session();
      const {client,wallet,account:user}=s;
      disconnected(false);wrong(false);setAccount(user);
      if(action==="Connect wallet"){setMessage("Connected to BNB Smart Chain testnet.");return}
      const blockTime=(await client.getBlock()).timestamp;
      if(action==="Delegate for one hour"||action==="Revoke delegation"){
        if(!same(account,user) || !delegate || !isAddress(delegate) || delegate===zeroAddress) throw new WalletNotice("Verify the delegate and reconnect.");
        const grant=action==="Delegate for one hour";
        if(grant && !confirm("Allow "+delegate+" to decrypt all eligible cUSDCMock data for this wallet for one hour? This can include past transfers and balances. Revocation cannot erase data already read.")){
          setMessage("Delegation cancelled.");return;
        }
        const request={account:user,address:acl,abi} as const;
        const tx=grant ? await wallet.writeContract({...request,functionName:"delegateForUserDecryption",args:[delegate,token,blockTime+3600n]})
          :await wallet.writeContract({...request,functionName:"revokeDelegationForUserDecryption",args:[delegate,token]});
        setHash(tx);
        const receipt=await client.waitForTransactionReceipt({hash:tx});
        if(receipt.status!=="success")throw new WalletNotice("Delegation change reverted.");
        setMessage(grant?"Token delegation confirmed for one hour.":"Token delegation revoked.");return;
      }
      if(action==="Mint USDCMock"||action==="Approve USDCMock"||action==="Wrap USDCMock"){
        if(!same(account,user)) throw new WalletNotice("Reconnect the selected account.");
        if(await client.readContract({address:token,abi,functionName:"underlying"})!==standard)throw new WalletNotice("Unexpected wrapper.");
        if(!/^\d+(\.\d{1,6})?$/.test(unitsInput)||parseUnits(unitsInput,6)<=0n||parseUnits(unitsInput,6)>=2n**64n)throw new WalletNotice("Enter a positive amount with up to six decimals.");
        const units=parseUnits(unitsInput,6);
        const mint=action==="Mint USDCMock";
        const wrap=action==="Wrap USDCMock";
        const request={account:user,address:wrap?token:standard,abi,
          functionName:wrap?"wrap":mint?"mint":"approve",args:[wrap||mint?user:token,units]} as const;
        await client.simulateContract(request);
        const tx=await wallet.writeContract(request);
        setHash(tx);
        setMessage("Waiting for a BSC testnet receipt…");
        const receipt=await client.waitForTransactionReceipt({hash:tx});
        if(receipt.status!=="success")throw new WalletNotice("Token transaction reverted.");
        setMessage(action+" confirmed. "+(wrap?"The wrapper received your request.":mint?"Next, approve the wrapper.":"Next, wrap the tokens."));
        return;
      }
      const escrow=action==="Revoke V2 operator"?v2:
        ["Create stream","Check opening","Authorize escrow","Revoke operator"].includes(action)?nextEscrow:escrowFor(BigInt(id||"0"));
      if(!configured || !same(account,user)) throw new WalletNotice("Verify configuration and reconnect.");
      if(await client.readContract({address:escrow,abi,functionName:"asset"}) !==
        (await import("viem")).getAddress(token)) throw new WalletNotice("Escrow token mismatch.");
      const stream=localId(BigInt(id || "0"));
      if(action==="Check index"){
        if(!hash)throw new WalletNotice("No receipt selected.");
        const response=await fetch("/api/settlements?tx="+hash,{cache:"no-store"});
        const body=await response.json();
        setMessage(body.message);return;
      }
      if(action==="Reveal balance"||action==="Reveal totals"||action==="Reveal portfolio"){
        if(!configured||!same(account,user))throw new WalletNotice("Reconnect first.");
        const balance=action==="Reveal balance";
        const ids=balance?[]:action==="Reveal portfolio"?selected.filter(r=>same(user,r.sender)||same(user,r.owner)).map(r=>BigInt(r.id)):[BigInt(id)];
        if(!balance&&!ids.length)throw new WalletNotice("No participant streams in this selection.");
        const rows=await Promise.all(ids.map(async stream=>{
          const base={address:escrowFor(stream),abi,args:[localId(stream)]} as const;
          const row=await client.readContract({...base,functionName:"streams"});
          const owner=await client.readContract({...base,functionName:"ownerOf"});
          if(!same(user,row[0])&&!same(user,owner))throw new WalletNotice("Participant wallet required.");
          return row;
        }));
        const contract=balance?token:escrow;
        setMessage("Sign a one-day permit to reveal your values.");
        const fhe=await confidential(s);
        const transportKeyPair=await fhe.generateTransportKeyPair();
        const signedPermit=await fhe.signDecryptionPermit({contractAddresses:balance?[token]:Array.from(new Set(ids.map(escrowFor))),signer:wallet,signerAddress:user,transportKeyPair,startTimestamp:Number(blockTime)-30,durationSeconds:86400});
        
        const decode=async(encryptedValue:Hex,contractAddress:Address=contract)=>BigInt(encryptedValue)===0n?0n:BigInt((await fhe.decryptValue({encryptedValue,contractAddress,transportKeyPair,signedPermit})).value);
        let result="",claimable=0n,expected=0n;
        let pending: {id:string;handle:Hex}|undefined;
        if(balance){
          const handle=await client.readContract({address:token,abi,functionName:"confidentialBalanceOf",args:[user]});
          result=formatUnits(await decode(handle),6)+" cUSDCMock";
        }else{
          let funded=0n,paid=0n,due=0n,refund=0n;
          for(const [i,row] of rows.entries()){
            const [f,p]=await Promise.all([decode(row[6],escrowFor(ids[i])),decode(row[7],escrowFor(ids[i]))]);
            funded+=f;paid+=p;
            const split=entitlement(f,p,row[1],row[2],row[3],row[4],blockTime);
            due+=split.due;refund+=split.refund;
          }
          claimable=action==="Reveal totals"?due:0n;expected=refund;
          result=(ids.length===1?"Stream #"+ids[0]:ids.length+" participant streams")+" · Funded "+formatUnits(funded,6)+" · Withdrawn "+formatUnits(paid,6)+" · Accrued unpaid "+formatUnits(due,6)+(rows.some(row=>row[4])?" · Calculated refund "+formatUnits(refund,6):"")+" cUSDCMock";
        }
        if(action==="Reveal totals"&&escrow===nextEscrow&&rows[0][4]&&same(rows[0][0],user)){
          const handle=await client.readContract({address:escrow,abi,functionName:"refunded",args:[stream]});
          if(!BigInt(handle))throw new WalletNotice("Refund state unavailable. Retry later.");
          const actual=await decode(handle,escrow);
          if(actual>expected)throw new WalletNotice("Unexpected refund totals. Refresh before continuing.");
          result+=" · Refunded "+formatUnits(actual,6)+" · Remaining "+formatUnits(expected-actual,6)+" cUSDCMock";
          if(actual<expected)pending={id,handle};
        }
        const owners=await Promise.all(ids.map(stream=>client.readContract({address:escrowFor(stream),abi,functionName:"ownerOf",args:[localId(stream)]})));
        if(!same((await wallet.getAddresses())[0],user)||await client.getChainId()!==97||owners.some((o,i)=>!same(o,user)&&!same(rows[i][0],user))||epoch!==generation.current||document.hidden)throw new WalletNotice("Wallet or view changed. Reveal again.");
        setRefundCheck(pending);
        if(claimable){paidHandle.current=rows[0][7];setClaim(id);setAvailable(claimable)}setSecret(result);setMessage("Private snapshot at the time of signing.");return;
      }

      const base={account:user,address:escrow,abi} as const;
      if(["Withdraw earned","Pause","Resume","Cancel stream","Transfer NFT"].includes(action)){
        if(stream<=0n)throw new WalletNotice("Choose a valid stream ID.");
        const [ownerNow,terms]=await Promise.all([
          client.readContract({...base,functionName:"ownerOf",args:[stream]}),
          client.readContract({...base,functionName:"streams",args:[stream]})
        ]);
        const ownershipAction=action==="Withdraw earned"||action==="Transfer NFT";
        if(!same(user,ownershipAction?ownerNow:terms[0]))throw new WalletNotice(ownershipAction?"Only the current owner can do this.":"Only the sender can do this.");
        if(action==="Withdraw earned"&&(claim!==id||terms[7]!==paidHandle.current||epoch!==generation.current))throw new WalletNotice("Reveal the latest totals before withdrawing.");
        const elapsed=(terms[3]||blockTime)-terms[1];
        if(action==="Pause"&&(!(terms[5]&1)||terms[3]||elapsed<0n||elapsed>=terms[2]))throw new WalletNotice("This stream cannot be paused now.");
        if(action==="Resume"&&!terms[3])throw new WalletNotice("This stream is not paused.");
        if(action==="Transfer NFT"&&(!(terms[5]&4)||elapsed>=terms[2]))throw new WalletNotice("This stream cannot be transferred.");
        if(action==="Cancel stream"&&(!(terms[5]&2)||elapsed>=terms[2]))throw new WalletNotice("This stream cannot be cancelled.");
        if(terms[4]&&action!=="Withdraw earned")throw new WalletNotice("This stream has already been cancelled.");
        if(action==="Withdraw earned"&&limit&&(escrow===legacy||!/^\d+(\.\d{1,6})?$/.test(limit)||parseUnits(limit,6)<=0n||parseUnits(limit,6)>available))throw new WalletNotice("Enter a positive amount within the revealed earnings, up to six decimals.");
        if(action==="Withdraw earned"&&!confirm("Withdraw "+(limit?"up to "+limit:"all accrued unpaid")+" cUSDCMock on stream #"+id+" to "+user+"?")){setMessage("Request cancelled.");return}
      }
      let tx:Hex;
      if(action==="Check opening"){
        if(!payroll||!next?.hash)throw new WalletNotice("No pending opening.");
        tx=next.hash as Hex;
      }else if(action==="Retry refund"){
        if(escrow!==nextEscrow||refundCheck?.id!==id)throw new WalletNotice("Reveal the remaining refund first.");
        const [terms,handle]=await Promise.all([
          client.readContract({...base,functionName:"streams",args:[stream]}),
          client.readContract({...base,functionName:"refunded",args:[stream]})
        ]);
        if(!same(terms[0],user)||!terms[4]||handle!==refundCheck.handle||document.hidden||generation.current!==epoch)
          throw new WalletNotice("Refund changed. Reveal the latest totals.");
        if(!confirm("Retry only the remaining refund on Next stream #"+id+"? This uses testnet gas."))return;
        tx=await wallet.writeContract({...base,functionName:"retryRefund",args:[stream]});
      }else if(action==="Revoke operator"||action==="Revoke V2 operator"){
        tx=await wallet.writeContract({...base,address:token,functionName:"setOperator",args:[escrow,0]});
      }else if(action==="Authorize escrow"){
        if(!confirm("Allow the Next escrow to transfer your confidential tokens for 10 minutes? This operator permission has no amount limit.")){setMessage("Request cancelled.");return;}
        tx=await wallet.writeContract({...base,address:token,functionName:"setOperator",args:[escrow,Number(blockTime)+600]});
      }else if(action==="Create stream"){
        if(payroll&&(uncertain||!next||next.hash||draftAmount||draftRecipient))throw new WalletNotice("Finish adding recipients and check pending receipts first.");
        if(!await client.readContract({address:token,abi,functionName:"isOperator",args:[user,escrow]}))throw new WalletNotice("Authorize the escrow first.");
        if(!isAddress(recipient)||[legacy,v2,nextEscrow,token,standard,acl].some(a=>same(recipient,a))||recipient===zeroAddress||same(user,recipient))throw new WalletNotice("Enter a different recipient wallet.");
        if(!/^\d+(\.\d{1,6})?$/.test(amount)||parseUnits(amount,6)<=0n||parseUnits(amount,6)>=2n**64n)throw new WalletNotice("Enter a positive uint64 amount with up to six decimals.");
        if(+minutes>52560000)throw new WalletNotice("Maximum duration is 36,500 days.");
        if(!Number.isSafeInteger(+minutes)||+minutes<1)throw new WalletNotice("Enter whole minutes.");
        const begins=start?Math.floor(Date.parse(start)/1000):0;
        if(vesting&&(!start||flags!==0))throw new WalletNotice("Set the agreed vesting start with all rights locked.");
        if(start && !(begins>Number(blockTime)))throw new WalletNotice("Choose a future start.");
        if(begins>Number(blockTime)+3153600000)throw new WalletNotice("Start must be within 36,500 days.");
        const code=await client.getCode({address:recipient});
        if(code&&code!=="0x"&&!confirm("Contract recipient. Next checks NFT receipt but cannot confirm the contract can manage a stream. Funds may become inaccessible. Continue?")){setMessage("Cancelled.");return}
        if(!confirm("Create a stream for "+recipient+" starting "+(begins?new Date(begins*1000).toISOString():"on confirmation")+" for "+minutes+" minutes? Rights include "+(["pause","cancel","transfer"].filter((_,i)=>flags&(1<<i)).join(", ")||"none")+". Sign a one-day permit to check your confidential balance first.")){setMessage("Cancelled.");return}
        setMessage("Checking your confidential balance…");
        const fhe=await confidential(s);
        const encryptedValue=await client.readContract({address:token,abi,functionName:"confidentialBalanceOf",args:[user]});
        if(!BigInt(encryptedValue))throw new WalletNotice("Wrap test tokens before funding a stream.");
        const transportKeyPair=await fhe.generateTransportKeyPair();
        const signedPermit=await fhe.signDecryptionPermit({contractAddresses:[token],signer:wallet,signerAddress:user,transportKeyPair,startTimestamp:Number(blockTime)-30,durationSeconds:86400});
        const decoded=await fhe.decryptValue({encryptedValue,contractAddress:token,transportKeyPair,signedPermit});
        if(BigInt(decoded.value)<parseUnits(amount,6))throw new WalletNotice("Confidential balance is too low. Wrap more tokens first.");
        setMessage("Encrypting the allocation locally…");
        const proof=await fhe.encryptValue({contractAddress:escrow,userAddress:user,value:{type:"uint64",value:parseUnits(amount,6)}});
        if(!same((await wallet.getAddresses())[0],user)||await client.getChainId()!==97||document.hidden)throw new WalletNotice("Wallet or view changed. Retry creation.");
        if(payroll){
          await vault.checkpoint(record(rows,true));
          if(!same((await wallet.getAddresses())[0],user)||await client.getChainId()!==97||document.hidden)throw new WalletNotice("Wallet or view changed. Check the saved draft.");
          mark(true)
        }
        tx=await wallet.writeContract({...base,functionName:"open",args:[recipient,BigInt(begins),BigInt(minutes)*60n,flags,proof.encryptedValue,proof.inputProof]});
        if(payroll){
          const items=rows.map(r=>r===next?{...r,hash:tx}:r);
          setHash(tx);setRows(items);mark(false);await vault.checkpoint(record(items,false));
        }
        setAmount("");
      }else if(action==="Withdraw earned"&&limit){
        setMessage("Encrypting the withdrawal limit…");
        const fhe=await confidential(s);
        const proof=await fhe.encryptValue({contractAddress:escrow,userAddress:user,value:{type:"uint64",value:parseUnits(limit,6)}});
        tx=await wallet.writeContract({...base,functionName:"withdrawPartial",args:[stream,proof.encryptedValue,proof.inputProof]});
      }else if(action==="Transfer NFT"){
        if(!isAddress(newOwner)||same(user,newOwner)||[legacy,v2,nextEscrow,token,standard,acl].some(a=>same(newOwner,a))||newOwner===zeroAddress)throw new WalletNotice("Enter a different owner address.");
        if(!confirm("Transfer stream #"+id+" and all unclaimed rights to "+newOwner+"? The new owner can see total funding and withdrawals, including earlier payouts. Previous owners may retain access to earlier encrypted values.")){setMessage("Request cancelled.");return;}
        tx=await wallet.writeContract({...base,functionName:"safeTransferFrom",args:[user,newOwner,stream]});
      }else if(action==="Pause"||action==="Resume"){
        tx=await wallet.writeContract({...base,functionName:"pause",args:[stream,action==="Pause"]});
      }else{
        if(action!=="Cancel stream"&&action!=="Withdraw earned")throw new WalletNotice("Unsupported wallet action.");
        if(action==="Cancel stream"&&!confirm("Stop accrual permanently and request a refund?")){setMessage("Request cancelled.");return;}
        tx=await wallet.writeContract({...base,functionName:action==="Cancel stream"?"cancel":"withdraw",args:[stream]});
      }
      setHash(tx);setMessage("Waiting for a receipt…");
      const receipt=await client.waitForTransactionReceipt({hash:tx,timeout:90000});
      if(receipt.status!=="success"){
        if(payroll&&(action==="Check opening"||action==="Create stream")){
          const items=rows.map(r=>r===next?{...r,hash:undefined}:r);setRows(items);await vault.checkpoint(record(items,false));
        }
        throw new WalletNotice("Transaction reverted.");
      }
      const {parseEventLogs}=await import("viem");
      const opened=parseEventLogs({abi,logs:receipt.logs,eventName:"Opened"}).find(l=>l.address.toLowerCase()===escrow.toLowerCase());
      if((action==="Create stream"||action==="Check opening")&&(!opened||!same(opened.args.owner,recipient)||!same(opened.args.sender,user)))throw new WalletNotice("Opening not verified. Check the receipt before retrying.");
      if(opened&&(action==="Create stream"||action==="Check opening")){
        if(payroll&&next){
          const [verified]=await reconcileProgram(user,[{recipient,amount,start:start?Date.parse(start)/1000:0,seconds:+minutes*60,period:1,flags}],{kind:"single",ref:tx,size:1});
          const items=rows.map(r=>r===next?{...r,...verified}:r);setRows(items);await vault.checkpoint(record(items,false));
        }
        setId(String(publicId(opened.args.id,nextEscrow)));setMessage("Stream #"+publicId(opened.args.id,nextEscrow)+" created. Open it to verify funding.");return}
      setSettlement(action==="Retry refund"||action==="Cancel stream"||action==="Withdraw earned");
      if(action==="Transfer NFT")setNewOwner("");
      setMessage(action==="Transfer NFT"?"NFT transferred. The new owner can claim unpaid earnings.":
        action==="Cancel stream"?"Cancelled. Check the indexed refund and verify your wallet balance.":
        action==="Withdraw earned"?"Withdrawal confirmed. Reveal totals to verify the amount.":action+" confirmed.");
    }catch(error){
      setMessage(notice(error));
    }finally{setBusy(false);if(!action.startsWith("Reveal")&&action!=="Check index")reload()}
  }
  const button=(label:Action,primary=false,disabled=false)=><button className={primary?"btn btn-primary":"btn"} disabled={busy||vault.busy||disabled||(label!=="Connect wallet"&&(!account||!configured))} onClick={()=>void run(label)}>{label}</button>;
  const form=all||mode==="Create stream";
  const enabled=!!current&&!!status&&!["completed","cancelled"].includes(status.status);
  const sender=same(account,current?.sender);
  const owner=same(account,current?.owner);
  const directoryRows=activity?payments:selected;
  const hasNext=activity?!!data?.more:BigInt(data?.count??0)>BigInt((page+1)*12);
  const exportRows=()=>{
    const csv=activity?[["Stream","Kind","Beneficiary","Block","Transaction"],...payments.map(r=>[r.id,r.kind,r.beneficiary,r.block,r.hash])]:
      [["Stream","Sender","Owner","Start UTC","Seconds","Status"],...selected.map(r=>[r.id,r.sender,r.owner,new Date(r.start*1000).toISOString(),r.duration,timing(r,data!.timestamp).status])];
    const a=document.createElement("a");a.href=URL.createObjectURL(new Blob([csv.map(r=>r.join(",")).join("\n")],{type:"text/csv"}));a.download="underflow-"+mode+".csv";a.click();setTimeout(()=>URL.revokeObjectURL(a.href),5000);
  };
  return <div className="app-root lv">
    <div className="app-backdrop-grid"/>
    <header className="lv-top"><Link href="/"><UnderflowLogo variant="dark" size="sm"/></Link><LiveNav/>
      {checkingWallet?<span role="status">Checking wallet…</span>:wrongNetwork&&!account?<button disabled={busy} onClick={()=>void run("Connect wallet")}>Switch network</button>:<WalletChoice connected={!!account} busy={busy}><button disabled={busy} onClick={()=>account?(disconnected(true),setRows([]),setAmount(""),setRecipient(""),setNewOwner(""),setHash(undefined),conceal(),setAccount(undefined),setMessage("Disconnected from this view.")):void run("Connect wallet")}>{account?shortAddress(account):"Connect wallet"}</button></WalletChoice>}
    </header>
    <main className="testnet workspace">
        <DataMode />
      <div className="lv-heading"><div><div className="lv-kicker"><i/> BSC TESTNET · {data?"BLOCK "+Number(data.block).toLocaleString("en-US"):"CHAIN 97"}</div>
        <h1>{detail?"Stream #"+routeId:title?title:payroll?"Payroll":vesting?"Vesting":mode}<span>.</span></h1></div>
        <div className="lv-actions"><button disabled={busy} onClick={reload}>Refresh</button>{!form&&<Link className="lv-primary" href="/app/streams/new">+ Create stream</Link>}</div>
      </div>
      {problem&&<div className="lv-notice" role="alert">{problem}</div>}
      <div role="status" className="lv-notice" hidden={form&&!account&&["Connect a wallet to check the network.","Switch to BSC testnet to continue.","Disconnected from this view."].includes(message)}>
        <div className="lv-row"><span>{message}</span>{secret&&<button className="btn" onClick={conceal}>Hide values</button>}</div>
        {secret&&<strong className="lv-match">{secret}</strong>}
        {hash&&<div><a href={"https://testnet.bscscan.com/tx/"+hash} target="_blank" rel="noreferrer">View receipt ↗</a> {settlement&&button("Check index")}</div>}
        {id&&form&&<Link href={"/app/streams/"+id}>Open stream #{id} ↗</Link>}
      </div>
      {insights&&data&&<CompactLedger key={(account??"guest")+JSON.stringify(data.settlements)} data={data} account={account} timeout={timeout}/>}
      {(mode==="Streams"||activity)&&<>
        <section className="lv-panel">
          <div className="lv-row"><h2>{activity?"Goldsky transfers":"Stream directory"}</h2><button className="btn" disabled={!directoryRows.length} onClick={exportRows}>Export CSV ↓</button></div>
          <p>{activity?"Openings, withdrawals and refunds matched to BSC receipts. A receipt alone cannot prove the amount.":"Filter this page by stream ID, address or status. Incoming and outgoing use your connected wallet."}</p>
          {activity&&<Link className="lv-manage" href="/app/launch#launch-activity">View Goldsky Launch transfers ↗</Link>}
          {activity&&!!data?.unverified&&<p role="status">{data.unverified} indexed transfers could not be verified and are omitted. Refresh to retry.</p>}
          <div className="workspace-filter"><input type="search" aria-label="Search current page" placeholder={activity?"Search by type, address, hash or ID":"Search streams"} value={filter} disabled={busy} onChange={e=>{conceal();setFilter(e.target.value)}}/>
            {!activity&&<select aria-label="Filter streams" value={scope} disabled={busy} onChange={e=>{conceal();setScope(e.target.value)}}>{["All","Incoming","Outgoing","active","scheduled","paused","completed","cancelled"].map(s=><option key={s}>{s}</option>)}</select>}</div>
          {activity?payments.map(r=><div key={r.hash+r.log} className="lv-item"><Link href={"/app/streams/"+r.id}>#{r.id} · {r.version}</Link><span>{r.kind} · {shortAddress(r.beneficiary)}</span><span>Block {r.block}</span><a className="lv-match" href={"https://testnet.bscscan.com/tx/"+r.hash} target="_blank" rel="noreferrer">Receipt ↗</a></div>):
          selected.map(r=><Link className="lv-item" key={r.id} href={"/app/streams/"+r.id}><strong>#{r.id} · {versionOf(BigInt(r.id))}</strong><span>{shortAddress(r.sender)} → {shortAddress(r.owner)}</span><span>{new Date(r.start*1000).toLocaleString()}</span><StatusBadge status={timing(r,data!.timestamp).status}/>↗</Link>)}
          {!directoryRows.length&&<p>{problem?"Data unavailable.":!data?"Reading BSC…":activity&&data.settlements===null?"Index unavailable.":!account&&["Incoming","Outgoing"].includes(scope)?"Connect a wallet to use this filter.":"No matches on this page."}</p>}
          {(page>0||hasNext)&&<div className="lv-actions"><button disabled={!page||busy} onClick={()=>{conceal();setPage(page-1)}}>Newer</button>Page {page+1}<button disabled={!hasNext||busy} onClick={()=>{conceal();setPage(page+1)}}>Older</button></div>}
        </section></>}
      {(mode==="Assets"||mode==="Settings"||(form&&account))&&<section className="lv-panel"><h2>Wallet balances</h2>
        <p>{account?info||"Reading wallet…":"Connect your test wallet to view balances and operator status."}</p>
        {button("Reveal balance",true)} {mode!=="Assets"&&<Link href="/app/assets">Manage tokens ↗</Link>}
      </section>}
      {(mode==="Assets"||all)&&<section className="lv-panel" id="tokens"><h2>Wrap test tokens</h2>
        <p>Get <a href="https://www.bnbchain.org/en/testnet-faucet" target="_blank" rel="noreferrer">tBNB for gas ↗</a>. Mint, approve and wrap in order. These amounts are public.</p>
        <label>USDCMock amount<input inputMode="decimal" value={unitsInput} disabled={busy} onChange={e=>setUnitsInput(e.target.value)}/></label>
        {button("Mint USDCMock")}{button("Approve USDCMock")}{button("Wrap USDCMock",true)}
      </section>}
      {(mode==="Assets"||all)&&<Unwrap account={account} key={account||"offline"} reload={reload}/>}
      {insights&&(account?<Audit account={account} timeout={timeout} key={account}/>:<section className="lv-panel"><h2>Auditor access</h2><p>Connect a finance or auditor wallet to manage and read scoped Next and V2 settlement reports.</p></section>)}
      {mode==="Settings"&&<section className="lv-panel"><details><summary>Wallet diagnostics</summary><WalletCheck connected={!!account}/></details></section>}
      {(mode==="Settings"||all)&&<><section className="lv-panel"><h2>Privacy and permissions</h2>
        <label>Hide decrypted amounts on this device after <select value={timeout} onChange={e=>{setTimeoutSeconds(Number(e.target.value));preference("liveTimeout",e.target.value)}}><option value={60}>1 minute</option><option value={300}>5 minutes</option></select></label>
        <p>Hiding amounts clears the display. A signed decryption permit lasts one day.</p>
        <p>The current escrow is Next. Earlier V2 permissions are separate.</p>{button("Revoke operator")}{button("Revoke V2 operator")}
      </section><section className="lv-panel"><h2>Goldsky delegation</h2><p>{account?(access||"Checking permission…"):"Connect to check access."}</p><p>{delegate}</p>
        <p>Optional access covers eligible cUSDCMock data for this wallet, including past transfers and balances. Revocation cannot erase retrieved records.</p>
        {button("Delegate for one hour")}{button("Revoke delegation")}
      </section></>}
      {detail&&current&&status&&<div className="lv-grid"><div className="lv-hero">
        <div className="lv-kicker">PARTICIPANTS · {versionOf(BigInt(current.id))} NFT #{String(localId(BigInt(current.id)))}</div><p>Sender<br/><a href={"https://testnet.bscscan.com/address/"+current.sender} target="_blank" rel="noreferrer">{shortAddress(current.sender,10,8)} ↗</a></p><p>Owner<br/><a href={"https://testnet.bscscan.com/address/"+current.owner} target="_blank" rel="noreferrer">{shortAddress(current.owner,10,8)} ↗</a></p>
        <p>{["Pausable","Cancelable","Transferable"].filter((_,i)=>current.flags&(1<<i)).join(" · ")||"Fixed terms"}</p>
        </div><div className="lv-paper"><StatusBadge status={status.status}/><div className="lv-percent">{Math.floor(status.percent)}%</div>
        <div className="lv-track"><div style={{width:status.percent+"%"}}/></div><p>{status.elapsed} / {current.duration} seconds · Effective start {new Date(current.start*1000).toLocaleString()}</p>
        <p>{current.stopped?"Cancelled "+new Date(current.stopped*1000).toLocaleString():current.paused?"Paused · "+(current.duration-status.elapsed)+" active seconds left":"End "+new Date((current.start+current.duration)*1000).toLocaleString()}</p>
        <a href={"https://testnet.bscscan.com/nft/"+escrowFor(BigInt(current.id))+"/"+localId(BigInt(current.id))} target="_blank" rel="noreferrer">View stream NFT ↗</a></div></div>}
      {mode==="Create stream"&&<div className="lv-actions">{["Single stream","Payroll","Vesting","Grants","Recurring payroll","Batch payments"].map((label,i)=><Link key={label} className={(title?label===title:i===(payroll?1:vesting?2:0))?"lv-primary":""} onClick={e=>{if(busy||(rows.length||program&&account)&&!confirm("Leave this queue? Unsaved edits will be lost."))e.preventDefault()}} href={"/app/streams/new"+["","?preset=payroll","?preset=vesting","?preset=grants","?preset=recurring","?preset=batch"][i]}>{label}</Link>)}</div>}
      {(form||detail)&&<fieldset id="create" disabled={busy}>
        <div className="test-grid">{form&&<article>
          {program==="grants"&&<p><Link href="/app/milestones">Fund a grant with onchain milestone votes ↗</Link> · <Link href="/app/team">Team grants</Link></p>}
          {!account?<PaymentGate checking={checkingWallet} wrong={wrongNetwork} busy={busy} connect={()=>void run("Connect wallet")}/>:<>
          {vesting&&<button className="btn" onClick={()=>{if(!advanced||confirm("Leave the cliff plan? Save a draft first."))expand(!advanced)}}>{advanced?"Use linear vesting":"Add vesting cliff"}</button>}
          {program||advanced?(account?<Programs key={account} account={account} program={program??"grants"} cliff={advanced} lock={setBusy} controls={<>{button("Authorize escrow")}{button("Revoke operator")}</>}/>:<p>Connect a BSC testnet wallet to prepare {advanced?"cliff vesting":title?.toLowerCase()}.</p>):<>
          <h2>{payroll?"Build a pay run":vesting?"Fund a vesting allocation":"Fund a stream · Next"}</h2>
          {vesting&&<p>Fixed cUSDCMock terms. The full funded balance vests linearly. No pause, cancellation or transfer. Verify the deposit after confirmation.</p>}
          {payroll&&<p>Up to 50 wallets. Each row opens one linear stream, signed individually. A blank start means each begins on confirmation. Save an encrypted copy to resume later. Verify actual funding for every receipt.</p>}
          {payroll&&account&&vault.box}
          <fieldset disabled={vault.busy}>
          {payroll&&uncertain&&<><p>Interrupted payment. Check wallet history before continuing.</p><button className="btn" onClick={()=>void recover()}>Resolve interruption</button></>}
          {!started&&<>
          {account&&<Contacts key={account} account={account} onPick={setRecipient}/>}
          <label>Recipient<input placeholder="0x…" value={draftRecipient} onChange={e=>setRecipient(e.target.value.trim())}/></label>
          <label>cUSDCMock amount<input type="password" autoComplete="off" inputMode="decimal" value={draftAmount} onChange={e=>setAmount(e.target.value)}/></label>
          </>}
          {payroll&&!uncertain&&(account?<Queue key={account} rows={rows} account={account} blocked={[legacy,v2,nextEscrow,token,standard,acl]} recipient={draftRecipient} amount={draftAmount} onChange={items=>{if(!items.length)vault.detach();setRows(items);setRecipient("");setAmount("")}}/>:<p>Connect your sending wallet to build the queue.</p>)}
          <fieldset disabled={started}>
          {(payroll||vesting)&&<div>{(vesting?[90,180,365,730]:[7,14,30]).map(days=><button key={days} type="button" className="btn" onClick={()=>setMinutes(String(days*1440))}>{days} days</button>)}</div>}
          <label>Duration in minutes<input type="number" min="1" value={minutes} onChange={e=>setMinutes(e.target.value)}/></label>
          <label>Local start {vesting?"· required":"· leave blank for now"}<input type="datetime-local" value={start} onChange={e=>setStart(e.target.value)}/></label>
          {start&&Number.isSafeInteger(+minutes)&&+minutes>0&&<label>Local end<input type="datetime-local" value={localEnd(start,+minutes)} onChange={e=>{if(e.target.value)setMinutes(String((Date.parse(e.target.value)-Date.parse(start))/60000))}}/></label>}
          {["Pausable","Cancelable","Transferable"].map((name,i)=><label key={name}><input type="checkbox" disabled={vesting} checked={!!(flags & 1<<i)} onChange={()=>setFlags(flags ^ 1<<i)}/> {name}</label>)}
          </fieldset>
          {vesting&&<Timeline start={start} minutes={minutes}/>}
          {payroll&&next&&<p>Next recipient · {next.recipient}</p>}
          {button("Authorize escrow")}{button("Create stream",true,payroll&&(uncertain||!next||!!next.hash||!!draftAmount||!!draftRecipient))}
          {payroll&&next?.hash&&button("Check opening")}{payroll&&button("Revoke operator")}
          <p>Authorize for ten minutes, then sign a balance check and creation. Funding can still change. Check the actual funded amount after confirmation.</p></fieldset></>}
          </>}
        </article>}
        {(all||current)&&<article id="manage">
          <h2>Manage entitlement</h2>
          {all&&<label>Stream ID<input inputMode="numeric" value={id} onChange={e=>{conceal();setId(e.target.value.replace(/[^0-9]/g,""));setMessage("Check the stream ID before signing.")}}/></label>}
          {button("Reveal totals",false,detail&&!owner&&!sender)}{claim===id&&BigInt(id)>2n&&<label>Withdrawal limit · leave blank for all earnings<input inputMode="decimal" type="password" autoComplete="off" value={limit} onChange={e=>setLimit(e.target.value)} placeholder="cUSDCMock"/></label>}{button("Withdraw earned",true,claim!==id||(detail&&!owner))}
          <p>Reveal totals first. Streams from #3 support partial withdrawals. The contract caps the payout at current unpaid earnings. Withdrawn totals include payments to previous owners.</p>
          {(all||sender)&&<><h3>Sender controls</h3>
          {(all||!current?.paused)&&button("Pause",false,detail&&(!(current!.flags&1)||status?.status!=="active"))}
          {(all||!!current?.paused)&&button("Resume",false,detail&&!(current!.flags&1))}
          {button("Cancel stream",false,detail&&(!enabled||!(current!.flags&2)))}
          {current?.stopped&&escrowFor(BigInt(current.id))===nextEscrow?<p>Reveal totals to check the actual refund. Retry is available only for an unpaid remainder.</p>:null}
          {refundCheck?.id===id&&button("Retry refund")}</>}
          {(all||owner&&enabled&&!!(current!.flags&4))&&<><label>New NFT owner<input placeholder="0x…" value={newOwner} onChange={e=>setNewOwner(e.target.value.trim())}/></label>{button("Transfer NFT")}</>}
          <Link className="lv-manage" href="/app/activity">View indexed activity ↗</Link>
        </article>}</div>
      </fieldset>}
      <footer><span>Experimental · Test tokens only</span><a href={"https://testnet.bscscan.com/address/"+(detail&&current?escrowFor(BigInt(current.id)):nextEscrow)} target="_blank" rel="noreferrer">Escrow ↗</a><Link href="/app/demo">Simulated workspace ↗</Link></footer>
    </main></div>
}

