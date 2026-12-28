import { getAddress } from "viem";
export const legacy = getAddress("0xd04101d084eFE669b44b213C76e15D11A0D08b57");
export const v2 = getAddress("0xe2ba6f6dc8b92ee20467455e0753678acb4d05b2");
export const nextEscrow = getAddress(
  "0x49fc14e6c905dad517d6eb770e14b7e316410b92",
);
export const escrows = [legacy, v2, nextEscrow] as const;
export const versionOf = (id: bigint) =>
  id <= 2n ? "V1" : id <= 4n || id % 2n === 0n ? "V2" : "Next";
// The four existing links are fixed. Next owns odd numbers from 5,
// V2 owns even numbers from 6. IDs never change when either contract grows.
export function escrowFor(id: bigint) {
  const version = versionOf(id);
  return version === "V1" ? legacy : version === "V2" ? v2 : nextEscrow;
}
export function localId(id: bigint) {
  if (id <= 2n) return id;
  if (id <= 4n) return id - 2n;
  return id % 2n === 0n ? id / 2n : (id - 3n) / 2n;
}
export function publicId(id: bigint, address = v2) {
  if (id < 1n) throw new Error("Invalid token ID");
  if (address === nextEscrow) return id * 2n + 3n;
  if (address === v2) return id <= 2n ? id + 2n : id * 2n;
  if (address === legacy && id <= 2n) return id;
  throw new Error("Token outside directory");
}
export function directory(v2Count: bigint, nextCount: bigint) {
  if (v2Count < 2n || nextCount < 0n) throw new Error("Incomplete directory");
  const count = 2n + v2Count + nextCount;
  const common = nextCount < v2Count - 2n ? nextCount : v2Count - 2n;
  const boundary = 4n + 2n * common;
  const has = (id: bigint) =>
    id > 0n &&
    (id <= 4n || localId(id) <= (escrowFor(id) === v2 ? v2Count : nextCount));
  function page(index: number) {
    const ids: bigint[] = [];
    for (
      let rank = count - BigInt(index) * 12n;
      rank > 0n && ids.length < 12;
      rank--
    ) {
      if (rank <= boundary) ids.push(rank);
      else
        ids.push(
          boundary + 2n * (rank - boundary) - (nextCount > common ? 1n : 0n),
        );
    }
    return ids;
  }
  return { count, has, page };
}
