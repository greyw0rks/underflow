import { parseAbi, keccak256, toBytes } from "viem";
export const vaultAddress =
  "0x8e3FD986e297E10ecb47180dA570A6490f581C36" as const;
export const vaultAbi = parseAbi([
  "function asset() view returns(address)",
  "function count() view returns(uint256)",
  "function awards(uint256) view returns(address,address,uint64,uint8,uint8,bytes32,bytes32,bytes32)",
  "function signer(uint256,address) view returns(bool)",
  "function voted(uint256,address) view returns(bool)",
  "function fund(address,bytes32,uint64,address[],uint8,bytes32,bytes) returns(uint256)",
  "function vote(uint256,bytes32,bool)",
  "function claim(uint256)",
  "event Funded(uint256 indexed id,address indexed sponsor,address indexed recipient,bytes32 terms,address[] reviewers)",
]);
export function milestoneDigest(terms: string) {
  if (!terms.trim()) throw Error("Enter milestone terms.");
  return keccak256(toBytes(terms));
}
