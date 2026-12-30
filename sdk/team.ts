export type PaymentDraft = {
  program: "batch" | "recurring" | "grants";
  csv: string;
  start: number;
  days: number;
  periods: number;
};
type Version = { version: 1; chainId: 97 };
export type TeamSnapshot = Version & {
  team: string;
  verified: { domain: string; expires: string } | null;
  requests: {
    id: string;
    created: string;
    released: string | null;
    expires: string;
    status: string;
  }[];
  drafts: {
    id: string;
    created: string;
    expires: string;
    request: string | null;
    status: string;
  }[];
};
export type DraftReceipt = Version & { id: string; expires: string };
export class TeamApiError extends Error {
  readonly status: number;
  constructor(status: number) {
    super("Team API returned HTTP " + status);
    this.status = status;
  }
}
// Server-side credentials only. Never bundle the key in a client application.
export function teamClient(
  key: string,
  origin = "https://underflow-g9jg.onrender.com",
  transport: typeof fetch = fetch,
) {
  if (typeof window !== "undefined" || !/^uf97_[a-f0-9]{64}$/.test(key))
    throw Error("Server-side team credential required.");
  const url = new URL(origin);
  if (
    url.username ||
    url.password ||
    url.pathname !== "/" ||
    url.search ||
    url.hash ||
    !(
      url.protocol === "https:" ||
      (url.protocol === "http:" &&
        ["127.0.0.1", "localhost"].includes(url.hostname))
    )
  )
    throw Error("Use a trusted HTTPS origin.");
  async function send<T extends Version>(
    method: "GET" | "POST",
    draft?: PaymentDraft,
    nonce?: string,
  ): Promise<T> {
    const res = await transport(url.origin + "/api/v1/team", {
      method,
      credentials: "omit",
      cache: "no-store",
      redirect: "error",
      headers: {
        Authorization: "Bearer " + key,
        ...(nonce
          ? { "Idempotency-Key": nonce, "Content-Type": "application/json" }
          : {}),
      },
      body: draft ? JSON.stringify(draft) : undefined,
    });
    if (!res.ok) throw new TeamApiError(res.status);
    const data = (await res.json()) as T;
    if (data.version !== 1 || data.chainId !== 97)
      throw Error("Unexpected team API version or chain.");
    return data;
  }
  return {
    snapshot: () => send<TeamSnapshot>("GET"),
    propose: (draft: PaymentDraft, idempotencyKey: string) => {
      if (!/^[a-zA-Z0-9_-]{12,80}$/.test(idempotencyKey))
        throw Error("Use a unique idempotency key.");
      return send<DraftReceipt>("POST", draft, idempotencyKey);
    },
  };
}
