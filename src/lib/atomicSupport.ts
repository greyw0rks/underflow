import type { Address } from "viem";

type Query = (params: [Address] | [Address, ["0x61"]]) => Promise<unknown>;
export type AtomicState =
  | "supported"
  | "ready"
  | "unsupported"
  | "unknown"
  | "unauthorized"
  | "unavailable"
  | "timeout";
export function atomicState(raw: unknown): AtomicState {
  if (!raw || typeof raw !== "object") return "unknown";
  const map = raw as Record<string, { atomic?: { status?: unknown } }>;
  const cap = map["0x61"]?.atomic ?? map["0x0"]?.atomic;
  const status = cap?.status;
  return status === "supported" ||
    status === "ready" ||
    status === "unsupported"
    ? status
    : "unknown";
}
export function deadline<T>(task: Promise<T>, milliseconds = 12000) {
  let timer: ReturnType<typeof setTimeout>;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject({ code: "timeout" }), milliseconds);
  });
  return Promise.race([task, timeout]).finally(() => clearTimeout(timer));
}
function code(e: unknown) {
  const err = e as { code?: number | string; cause?: { code?: number } };
  return err?.cause?.code ?? err?.code;
}
export async function atomicSupport(
  address: Address,
  query: Query,
): Promise<{ state: AtomicState; error?: number; detail?: string }> {
  try {
    let response: unknown;
    try {
      response = await deadline(query([address, ["0x61"]]));
    } catch (e) {
      if (code(e) !== -32602) throw e;
      response = await deadline(query([address]));
    }
    const state = atomicState(response);
    return state === "unknown"
      ? { state, detail: diagnostic(response) }
      : { state };
  } catch (e) {
    const c = code(e);
    return {
      state:
        c === "timeout"
          ? "timeout"
          : c === 4100 || c === 4001
            ? "unauthorized"
            : "unavailable",
      error: typeof c === "number" ? c : undefined,
    };
  }
}
export const explanations: Record<AtomicState, string> = {
  supported:
    "Atomic batching reported for BSC testnet. A confirmed receipt is still required.",
  ready:
    "The wallet requires an account upgrade. Underflow will not request one. Use separate openings.",
  unsupported:
    "The wallet reports atomic batching is unsupported on BSC testnet.",
  unknown:
    "This wallet does not report atomic batching on chain 97. Use one opening at a time.",
  unauthorized:
    "Wallet access was declined or is required. Connect a test account first.",
  unavailable:
    "The wallet could not answer the capability check. Use one opening at a time.",
  timeout: "Wallet did not respond. Unlock it and try again.",
};

// Only for the read-only checker. Never use a control network to enable writes.
export function diagnostic(raw: unknown): string {
  if (!raw || typeof raw !== "object" || Array.isArray(raw))
    return "Unrecognized capability response.";
  const map = raw as Record<string, unknown>;
  if (!Object.keys(map).every((k) => /^0x[0-9a-f]+$/i.test(k)))
    return "Nonstandard capability keys.";
  const entry = map["0x61"] ?? map["0x0"];
  if (entry === undefined) return "Chain 97 omitted.";
  if (!entry || typeof entry !== "object" || Array.isArray(entry))
    return "Invalid chain entry.";
  return "atomic" in entry ? "Unrecognized atomic status." : "No atomic entry.";
}
export async function compareTestnets(query: () => Promise<unknown>) {
  try {
    const raw = await deadline(query());
    const control = (raw as Record<string, unknown> | undefined)?.["0xaa36a7"];
    const status = atomicState(raw);
    const reference = atomicState({ "0x61": control });
    return (
      "Cross-check · " +
      (status === "unknown"
        ? diagnostic(raw)
        : "Chain 97 returned " + status + ".") +
      " Sepolia control · " +
      (reference === "unknown" ? "not reported" : reference) +
      "."
    );
  } catch {
    return "Cross-check unavailable.";
  }
}
