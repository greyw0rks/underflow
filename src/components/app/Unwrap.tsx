"use client";
import {notice,WalletNotice,preference} from "@/lib/wallet";
import {useEffect,useState} from "react";
import {parseAbi,parseEventLogs,parseUnits,formatUnits,zeroAddress,type Address,type Hex} from "viem";
import {confidential,session} from "@/lib/wallet";

const token="0xbD875FBC6048461f703691793049Da082CeF9e78";
const abi=parseAbi([
 "function unwrap(address,address,bytes32,bytes) returns(bytes32)",
 "function unwrapRequester(bytes32) view returns(address)",
 "function finalizeUnwrap(bytes32,uint64,bytes)",
 "event UnwrapRequested(address indexed receiver,bytes32 indexed request,bytes32 amount)"
]);
export function Unwrap({account,reload}:{account?:Address;reload:()=>void}){
 const key="underflow:unwrap:97:"+account?.toLowerCase();
 const [amount,setAmount]=useState(""),[hash,setHash]=useState(""),[status,setStatus]=useState(""),[busy,setBusy]=useState(false);
 useEffect(()=>{setHash(account?preference(key)||"":"");setStatus("");setAmount("")},[key,account]);
 async function run(start:boolean){
   setBusy(true);setStatus("Checking wallet…");
   try{
     const s=await session();
     const {client,wallet,account:user}=s;
     if(account?.toLowerCase()!==user.toLowerCase())throw new WalletNotice("Reconnect this wallet.");
     let tx=hash;
     if(start){
       const saved=preference(key);
       if(saved&&!confirm("A previous unwrap hash is saved. Keep a copy before replacing it. Continue?")){setHash(saved);setStatus("Previous request restored.");return}
       if(!/^\d+(\.\d{1,6})?$/.test(amount)||parseUnits(amount,6)<=0n||parseUnits(amount,6)>=2n**64n)throw new WalletNotice("Enter a positive amount with up to six decimals.");
       if(!confirm("Unwrap "+amount+" cUSDCMock to your own wallet? The amount becomes public.")){setStatus("Request cancelled.");return}
       setStatus("Encrypting your request…");
       const fhe=await confidential(s);
       const proof=await fhe.encryptValue({contractAddress:token,userAddress:user,value:{type:"uint64",value:parseUnits(amount,6)}});
       tx=await wallet.writeContract({address:token,account:user,abi,functionName:"unwrap",args:[user,user,proof.encryptedValue,proof.inputProof]});
       setHash(tx);preference(key,tx);setAmount("");
     }
     if(!/^0x[a-f0-9]{64}$/i.test(tx))throw new WalletNotice("Enter the BSC request transaction hash.");
     setStatus("Confirming the unwrap request…");
     const receipt=await client.waitForTransactionReceipt({hash:tx as Hex,timeout:60000});
     const event=parseEventLogs({abi,logs:receipt.logs,eventName:"UnwrapRequested"}).find(e=>e.address.toLowerCase()===token.toLowerCase()&&e.args.receiver.toLowerCase()===user.toLowerCase());
     if(!event||receipt.status!=="success")throw new WalletNotice("No successful unwrap for your wallet in this receipt.");
     const {request,amount:handle}=event.args;
     const pending=async()=>await client.readContract({abi,address:token,functionName:"unwrapRequester",args:[request]})!==zeroAddress;
     setStatus("Checking the public settlement proof…");
     const fhe=await confidential(s);
     const proof=await fhe.decryptPublicValuesWithSignatures({encryptedValues:[handle]});
     const units=BigInt(proof.clearValues[0].value);
     if(await pending()){
       if(start){setStatus("Request confirmed. Check again to finalize if it is still pending.");return}
       try{
         const req={address:token,abi,account:user,functionName:"finalizeUnwrap",args:[request,units,proof.checkSignaturesArgs.decryptionProof]} as const;
         await client.simulateContract(req);
         if(await pending()){
           const final=await wallet.writeContract(req);
           await client.waitForTransactionReceipt({hash:final});
         }
       }catch(err){if(await pending())throw err}
       if(await pending())throw new WalletNotice("Still pending. Check again shortly.");
     }
     setStatus(units===0n?"Finalized with zero payout. Check your confidential balance.":"Finalized · "+formatUnits(units,6)+" USDCMock to your wallet.");
     if(preference(key)===tx)preference(key,"");reload();
   }catch(e){setStatus(notice(e)+" If already submitted, retry with the request hash.")}
   finally{setBusy(false)}
 }
 return <section className="lv-panel"><h2>Unwrap cUSDCMock</h2>
 <p>Return test tokens to your connected wallet. The payout is public. Keep the request hash until settlement.</p>
 <label>Amount<input inputMode="decimal" autoComplete="off" value={amount} disabled={busy} onChange={e=>setAmount(e.target.value)}/></label>
 <button className="btn btn-primary" disabled={!account||busy||!!hash} onClick={()=>void run(true)}>Request unwrap</button>
 <label>Request transaction hash<input value={hash} disabled={busy} placeholder="0x…" onChange={e=>setHash(e.target.value.trim())}/></label>
 <button className="btn" disabled={!account||busy||!hash} onClick={()=>void run(false)}>Check &amp; finalize</button>
 {/^0x[a-f0-9]{64}$/i.test(hash)&&<a href={"https://testnet.bscscan.com/tx/"+hash} target="_blank" rel="noreferrer">Request receipt ↗</a>}
 {!!hash&&<button className="btn" disabled={busy} onClick={()=>{setHash("");setStatus("")}}>Clear field</button>}
 <p role="status">{status}</p></section>
}

