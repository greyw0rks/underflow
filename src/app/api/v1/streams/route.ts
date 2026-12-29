import { GET as snapshot } from "../../live/route";
export async function GET(req: Request) {
  const q = new URL(req.url).searchParams;
  if (
    [...q.keys()].some((k) => !["page", "activity", "id"].includes(k)) ||
    !["0", "1"].includes(q.get("activity") ?? "0")
  )
    return Response.json({ error: "Invalid query" }, { status: 400 });
  const result = await snapshot(req);
  if (!result.ok) return result;
  const { block, timestamp, count, streams, settlements, unverified, more } =
    await result.json();
  return Response.json(
    {
      version: 1,
      chainId: 97,
      block,
      timestamp,
      count,
      streams,
      settlements,
      unverified,
      more,
    },
    { headers: { "Cache-Control": "no-store" } },
  );
}
