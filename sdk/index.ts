import {
  getAddress,
  isAddress,
  parseUnits,
  zeroAddress,
  type Address,
} from "viem";

export type Allocation = { recipient: string; amount: string };
export type Stream = {
  id: string;
  sender: Address;
  owner: Address;
  start: number;
  duration: number;
  paused: number;
  stopped: number;
  flags: number;
};
export const chainId = 97;

export function payroll(
  rows: Allocation[],
  sender: string,
  excluded: string[] = [],
) {
  if (!rows.length || rows.length > 50) throw Error("Choose 1–50 recipients.");
  const blocked = new Set(
    [zeroAddress, sender, ...excluded].map((a) => getAddress(a)),
  );
  const seen = new Set<string>();
  let total = 0n;
  const items = rows.map(({ recipient, amount }, i) => {
    const at = "Row " + (i + 1) + ": ";
    if (!isAddress(recipient) || blocked.has(getAddress(recipient)))
      throw Error(at + "choose another recipient.");
    const address = getAddress(recipient);
    if (seen.has(address)) throw Error(at + "duplicate recipient.");
    seen.add(address);
    if (!/^\d{1,14}(\.\d{1,6})?$/.test(amount))
      throw Error(at + "use up to six decimal places.");
    const units = parseUnits(amount, 6);
    if (units <= 0n || units >= 2n ** 64n)
      throw Error(at + "amount outside the token range.");
    total += units;
    return { recipient: address, amount, units };
  });
  if (total >= 2n ** 64n) throw Error("Total exceeds the token balance limit.");
  return { items, total };
}
export function parsePayroll(text: string): Allocation[] {
  if (text.length > 8192) throw Error("CSV is too large.");
  const lines = text.trim().split(/\r?\n/);
  if (/^recipient,amount$/i.test(lines[0])) lines.shift();
  return lines.map((line, i) => {
    const fields = line.split(",").map((x) => x.trim());
    if (fields.length !== 2)
      throw Error("Expected recipient,amount on row " + (i + 1) + ".");
    return { recipient: fields[0], amount: fields[1] };
  });
}
export function vesting(
  start: number,
  minutes: number,
  now = Math.floor(Date.now() / 1000),
) {
  if (
    ![start, minutes, now].every(Number.isSafeInteger) ||
    start <= now ||
    start - now > 3153600000 ||
    minutes < 1 ||
    minutes > 52560000 ||
    !Number.isSafeInteger(start + minutes * 60)
  )
    throw Error("Choose a future start and 1–52,560,000 whole minutes.");
  return {
    start,
    duration: minutes * 60,
    end: start + minutes * 60,
    flags: 0 as const,
  };
}
export function vested(
  units: bigint,
  terms: ReturnType<typeof vesting>,
  at: number,
) {
  if (units < 0n || !Number.isSafeInteger(at) || terms.duration <= 0)
    throw Error("Invalid vesting input.");
  return (
    (units * BigInt(Math.min(terms.duration, Math.max(0, at - terms.start)))) /
    BigInt(terms.duration)
  );
}
export function client(
  origin = "https://underflow-g9jg.onrender.com",
  request: typeof fetch = fetch,
) {
  return {
    async stream(id: string, signal?: AbortSignal): Promise<Stream> {
      if (!/^[1-9]\d{0,75}$/.test(id)) throw Error("Invalid stream ID.");
      const res = await request(new URL("/api/live?id=" + id, origin), {
        signal,
        credentials: "omit",
      });
      if (!res.ok) throw Error("Stream lookup failed (" + res.status + ").");
      const row = (await res.json()).streams?.[0];
      if (
        row?.id !== id ||
        !isAddress(row.sender) ||
        !isAddress(row.owner) ||
        ![row.start, row.duration, row.paused, row.stopped, row.flags].every(
          (n) => Number.isSafeInteger(n) && n >= 0,
        ) ||
        !row.duration
      )
        throw Error("Invalid stream response.");
      return row;
    },
  };
}

export function api(
  origin = "https://underflow-g9jg.onrender.com",
  request: typeof fetch = fetch,
) {
  async function get(path: string, signal?: AbortSignal) {
    const res = await request(new URL("/api/v1/" + path, origin), {
      signal,
      credentials: "omit",
    });
    if (!res.ok) throw Error("Underflow API status " + res.status);
    const data = await res.json();
    if (data?.version !== 1 || data.chainId !== 97)
      throw Error("Unexpected API version or network");
    return data;
  }
  return {
    async streams(page = 0, activity = false, signal?: AbortSignal) {
      if (!Number.isInteger(page) || page < 0 || page > 10000)
        throw Error("Invalid page");
      const data = await get(
        "streams?page=" + page + "&activity=" + Number(activity),
        signal,
      );
      if (
        !Array.isArray(data.streams) ||
        !data.streams.every(
          (s: Stream) => isAddress(s.sender) && isAddress(s.owner),
        )
      )
        throw Error("Invalid streams");
      return data as {
        streams: Stream[];
        block: string;
        timestamp: number;
        count: string;
        settlements: unknown[] | null;
        more: boolean;
        unverified: number;
      };
    },
    async milestone(id: string, signal?: AbortSignal) {
      if (!/^[1-9]\d{0,75}$/.test(id)) throw Error("Invalid ID");
      const data = await get("milestones?id=" + id, signal);
      if (
        data.id !== id ||
        !isAddress(data.sponsor) ||
        !isAddress(data.recipient) ||
        !/^0x[a-fA-F0-9]{64}$/.test(data.terms)
      )
        throw Error("Invalid milestone");
      return data as {
        id: string;
        vault: Address;
        sponsor: Address;
        recipient: Address;
        terms: `0x${string}`;
        approvals: number;
        quorum: number;
        deadline: number;
        state: "approved" | "expired" | "pending";
      };
    },
  };
}
