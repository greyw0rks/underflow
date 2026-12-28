import {createPublicClient,createWalletClient,http,custom,type EIP1193Provider} from "viem";
import {bscTestnet,sepolia} from "viem/chains";
export function isRemote(){return preference("underflow:connector")==="wc"}
export async function endTeamSession(){
 const r=await fetch("/api/team",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({action:"logout"}),keepalive:true});
 if(!r.ok)throw new WalletNotice("Could not sign out. Retry when connected.");
}
const remote=async()=> (await import("./pairing")).remote();
const remoteProvider={
 request:async(args:{method:string;params?:unknown[]})=>{
   const p=await remote();
   if(!p.session){
    if(args.method==="eth_accounts")return [];
    if(args.method==="eth_chainId")return "0x61";
    throw new WalletNotice("Reconnect WalletConnect to continue.");
   }
   if(args.method==="eth_requestAccounts"||args.method==="eth_accounts")return p.accounts;
   return p.request(args);
 },
 on:(name:string,fn:(...args:unknown[])=>void)=>{void remote().then(p=>p.events.on(name,fn)).catch(()=>{})},
 removeListener:(name:string,fn:(...args:unknown[])=>void)=>{void remote().then(p=>p.events.removeListener(name,fn)).catch(()=>{})}
} as unknown as EIP1193Provider;
export function injected() {
  if(isRemote())return remoteProvider;
  return (window as Window & { ethereum?: EIP1193Provider }).ethereum;
}
export async function session() {
  const provider = injected();
  if (!provider) throw new WalletNotice("Open this page in a browser with an Ethereum wallet.");
  const transport = custom(provider);
  const wallet = createWalletClient({chain:bscTestnet,transport});
  const client = createPublicClient({chain:bscTestnet,transport});
  const [account] = await wallet.requestAddresses();
  if (!account) throw new WalletNotice("No wallet selected.");
  if (await client.getChainId() !== bscTestnet.id) {
    try { await wallet.switchChain({id:bscTestnet.id}); }
    catch (e) {
      if ((e as {code?:number}).code !== 4902) throw e;
      await wallet.addChain({chain:bscTestnet});
      await wallet.switchChain({id:bscTestnet.id});
    }
    if (await client.getChainId() !== 97) throw new WalletNotice("Switch to BSC testnet and reconnect.");
  }
  return {account,wallet,client};
}
export async function confidential({client}:Awaited<ReturnType<typeof session>>) {
  const [sdk,chains] = await Promise.all([import("@fhevm/sdk/viem"),import("@fhevm/sdk/chains")]);
  sdk.setFhevmRuntimeConfig({singleThread:true,wasmAssetLoadMode:"embedded-base64"});
  // Zama verifies the public encryption key against its Ethereum testnet KMS.
  const verifier=createPublicClient({chain:sepolia,transport:http("https://ethereum-sepolia-rpc.publicnode.com")});
  return sdk.createFhevmClient({chain:chains.bscTestnet,publicClient:client,
    options:{keyVerification:{chain:chains.sepolia,client:verifier}}});
}

export function preference(key:string,value?:string) {
  try {
    if(value===undefined)return localStorage.getItem(key);
    if(value==="")localStorage.removeItem(key);
    else localStorage.setItem(key,value);
  }catch{/* Storage is optional in private browsing. */}
}
export function disconnected(value?:boolean,signedOut=false){
  try{
    if(value!==undefined)sessionStorage.setItem("underflow:offline",String(value));
    if(value===true){
      if(!signedOut)void endTeamSession().catch(()=>{});
      if(isRemote()){
        preference("underflow:connector","");
        void remote().then(p=>p.disconnect()).catch(()=>{});
      }
    }
    return sessionStorage.getItem("underflow:offline")==="true";
  }catch{return false}
}
export class WalletNotice extends Error {}
export function notice(error:unknown){
  if(error instanceof WalletNotice)return error.message;
  if((error as {code?:number})?.code===4001)return "Wallet request cancelled.";
  return "Request failed. Check the network, wallet permissions and any pending receipts before retrying.";
}
