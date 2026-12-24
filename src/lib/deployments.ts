import {getAddress} from "viem";
export const legacy=getAddress("0xd04101d084eFE669b44b213C76e15D11A0D08b57");
export const v2=getAddress("0xe2ba6f6dc8b92ee20467455e0753678acb4d05b2");
// Preserve the two original public URLs. V2 contract IDs are one-based.
export function escrowFor(id:bigint){return id===1n||id===2n?legacy:v2}
export function localId(id:bigint){return id>2n?id-2n:id}
export function publicId(id:bigint){return id+2n}
