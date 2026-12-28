import type {Hex} from "viem";

// A timeout leaves the round sealed. Only the caller can submit a fresh proof.
export async function launchProof(
  obtain:()=>Promise<{clearValues:readonly {value:unknown}[];checkSignaturesArgs:{decryptionProof:Hex}}>,
  timeoutMs=60000
) {
  let timer:ReturnType<typeof setTimeout>|undefined;
  try {
    const proof=await Promise.race([obtain(),new Promise<never>((_,reject)=>{
      timer=setTimeout(()=>reject(new Error("Proof timeout")),timeoutMs);
    })]);
    const value=String(proof.clearValues[0]?.value);
    const signature=proof.checkSignaturesArgs.decryptionProof;
    if(proof.clearValues.length!==1||!["0","1","true","false"].includes(value)||!/^0x([a-fA-F0-9]{2})+$/.test(signature))
      throw new Error("Invalid proof result");
    return {success:value==="true"||value==="1",signature};
  } finally {clearTimeout(timer)}
}
