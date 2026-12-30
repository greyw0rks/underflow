import type { Pool, PoolClient } from "pg";
import {
  createPublicClient,
  getAddress,
  http,
  parseAbi,
  parseEventLogs,
  type Hex,
  zeroAddress,
} from "viem";
import { bscTestnet } from "viem/chains";
import { nextEscrow, publicId } from "./deployments";
import { teamPlan, type Draft } from "./teamPlan";
import { vaultAddress, vaultAbi } from "../../sdk/vault";

const abi = parseAbi([
  "event Opened(uint256 indexed id,address indexed sender,address indexed owner)",
  "function streams(uint256) view returns(address,uint64,uint64,uint64,uint64,uint8,bytes32,bytes32)",
]);
const chain = createPublicClient({
  chain: bscTestnet,
  transport: http(process.env.BSC_TESTNET_RPC_URL, {
    timeout: 10000,
    retryCount: 0,
    batch: true,
  }),
});
export async function awardSponsor(id: string) {
  if ((await chain.getChainId()) !== 97) throw Error();
  const [sponsor] = await chain.readContract({
    address: vaultAddress,
    abi: vaultAbi,
    functionName: "awards",
    args: [BigInt(id)],
  });
  return sponsor === zeroAddress ? null : sponsor;
}
type Entry = {
  id: string;
  org: string;
  maker: string;
  draft: Draft;
  tx: Hex;
  created: Date;
  released: Date;
};
export async function inspect(entry: Entry, rpc = chain) {
  const { tx: hash, maker, created, draft, released } = entry;
  if ((await rpc.getChainId()) !== 97) throw Error("Wrong network");
  const receipt = await rpc.getTransactionReceipt({ hash });
  const block = await rpc.getBlock({ blockNumber: receipt.blockNumber });
  if (
    receipt.transactionHash.toLowerCase() !== hash ||
    block.hash !== receipt.blockHash ||
    (await rpc.getBlockNumber({ cacheTime: 0 })) < receipt.blockNumber + 2n
  )
    throw Error("Pending");
  const mismatch = { status: "mismatch", streams: [] };
  if (block.timestamp < BigInt(Math.floor(released.getTime() / 1000)))
    return mismatch;
  if (receipt.status === "reverted")
    return getAddress(receipt.from) === maker
      ? { status: "reverted", streams: [] }
      : mismatch;
  const rows = teamPlan(
    draft,
    maker,
    Math.floor(created.getTime() / 1000),
  ).openings;
  const events = parseEventLogs({
    abi,
    eventName: "Opened",
    logs: receipt.logs,
  }).filter((l) => getAddress(l.address) === nextEscrow);
  if (
    events.length !== rows.length ||
    new Set(events.map((e) => e.args.id)).size !== rows.length
  )
    return mismatch;
  const matches = await Promise.all(
    events.map(async ({ args: { id, sender, owner } }, i) => {
      const r = rows[i];
      if (sender !== maker || owner !== getAddress(r.recipient)) return false;
      const [from, start, duration, , , flags] = await rpc.readContract({
        address: nextEscrow,
        abi,
        functionName: "streams",
        args: [id],
        // Team schedules never set the pause bit. Their start, duration, sender and flags are immutable.
      });
      return (
        from === maker &&
        start === (r.start ? BigInt(r.start) : block.timestamp) &&
        duration === BigInt(r.seconds) &&
        (flags & 1) === 0 &&
        flags === r.flags
      );
    }),
  );
  return matches.every(Boolean)
    ? {
        status: "opened",
        streams: events.map((e) => String(publicId(e.args.id, nextEscrow))),
      }
    : mismatch;
}
// No RPC waits under organization locks. Compare the hash again before committing.
export async function reconcile(db: Pool, org?: string, id?: string) {
  const { rows } = await db.query<Entry>(
    `SELECT r.id,r.org,r.created,r.released,r.draft,r.maker,e.tx
 FROM underflow_team.executions e JOIN underflow_team.requests r ON r.id=e.request
 WHERE e.status='pending' AND ($1::uuid IS NULL OR (r.org=$1 AND r.id=$2))
 ORDER BY e.checked NULLS FIRST,e.submitted LIMIT 12`,
    [org, id],
  );
  let verified = 0;
  const stopAt = Date.now() + 40000;
  for (const entry of rows) {
    if (Date.now() > stopAt) break;
    const result = await inspect(entry).catch(() => null);
    const bind = [entry.id, entry.tx];
    if (!result) {
      await db.query(
        "UPDATE underflow_team.executions SET checked=now() WHERE request=$1 AND tx=$2 AND status='pending'",
        bind,
      );
      continue;
    }
    const save = async (status: string, streams: string[]) =>
      db.query(
        `WITH change AS (
   UPDATE underflow_team.executions SET checked=now(),status=$3,streams=$4
   WHERE request=$1 AND tx=$2 AND status='pending' RETURNING request)
   INSERT INTO underflow_team.journal(org,actor,action,subject)
   SELECT $5,'worker',$6,request::text FROM change`,
        [...bind, status, streams, entry.org, "receipt:" + status],
      );
    try {
      if (
        (await save(result.status, result.streams)).rowCount &&
        result.status === "opened"
      )
        verified++;
    } catch (e) {
      if ((e as { code?: string }).code !== "23505") throw e;
      await save("mismatch", []);
    }
  }
  return verified;
}
export async function history(
  c: PoolClient,
  org: string,
  actor: string,
  admin: boolean,
) {
  const params = [org, actor, admin];
  const { rows } = await c.query(
    `SELECT r.id,r.cycle,r.maker,r.signers,r.created,r.released,r.expires,r.draft->>'program' AS program,
 r.draft->>'start' AS start,e.tx,e.checked,e.streams,
 CASE WHEN r.signers IS NOT NULL THEN 'treasury' WHEN r.state='released' THEN coalesce(e.status,'authorized') WHEN r.state!='open' THEN r.state
 WHEN p.revision!=r.revision THEN 'superseded' WHEN r.expires<=now() THEN 'expired'
 WHEN (SELECT count(*) FROM underflow_team.votes v WHERE v.request=r.id)>=p.quorum THEN 'approved' ELSE 'awaiting votes' END status
 FROM underflow_team.requests r JOIN underflow_team.policies p ON p.org=r.org
 LEFT JOIN underflow_team.executions e ON e.request=r.id
 WHERE r.org=$1 AND (r.maker=$2 OR $3) ORDER BY r.created DESC LIMIT 100`,
    params,
  );
  const missed = await c.query(
    "SELECT subject,created FROM underflow_team.journal WHERE org=$1 AND (actor=$2 OR $3) AND action='payrollMissed' ORDER BY seq DESC LIMIT 20",
    params,
  );
  const grants = await c.query(
    "SELECT award,label,sponsor FROM underflow_team.grant_links WHERE org=$1 AND (sponsor=$2 OR $3) ORDER BY created DESC LIMIT 100",
    params,
  );
  const worker = await c.query(
    "SELECT finished FROM underflow_team.worker_runs WHERE trigger_type='schedule' ORDER BY id DESC LIMIT 1",
  );
  return {
    rows,
    missed: missed.rows,
    grants: grants.rows,
    lastTick: worker.rows[0]?.finished,
  };
}
