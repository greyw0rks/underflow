// Version 1 envelopes. Wallet, chain, contract and workflow are authenticated externally.
const enc = new TextEncoder();
function pack(data: Uint8Array) {
  return btoa(Array.from(data, (b) => String.fromCharCode(b)).join(""));
}
function unpack(s: string) {
  return Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
}
export async function draftKey(
  pass: string,
  salt = crypto.getRandomValues(new Uint8Array(16)),
) {
  if (pass.length < 12 || salt.length !== 16)
    throw Error("Use a passphrase of at least 12 characters.");
  const material = await crypto.subtle.importKey(
    "raw",
    enc.encode(pass),
    "PBKDF2",
    false,
    ["deriveKey"],
  );
  const key = await crypto.subtle.deriveKey(
    { name: "PBKDF2", hash: "SHA-256", salt, iterations: 600000 },
    material,
    { name: "AES-GCM", length: 256 },
    false,
    ["encrypt", "decrypt"],
  );
  return { key, salt };
}
export async function seal(
  context: string,
  secret: Awaited<ReturnType<typeof draftKey>>,
  value: unknown,
) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ciphertext = await crypto.subtle.encrypt(
    { name: "AES-GCM", iv, additionalData: enc.encode(context) },
    secret.key,
    enc.encode(JSON.stringify(value)),
  );
  return [
    "uf1",
    pack(secret.salt),
    pack(iv),
    pack(new Uint8Array(ciphertext)),
  ].join(".");
}
export async function unseal(context: string, pass: string, raw: string) {
  if (raw.length > (context === "underflow-audit-v1-97" ? 4000000 : 250000))
    throw Error();
  const [v, s, i, c, ...extra] = raw.split(".");
  const iv = unpack(i);
  if (v !== "uf1" || extra.length || iv.length !== 12) throw Error();
  const secret = await draftKey(pass, unpack(s));
  const bytes = await crypto.subtle.decrypt(
    { name: "AES-GCM", iv, additionalData: enc.encode(context) },
    secret.key,
    unpack(c),
  );
  return { secret, value: JSON.parse(new TextDecoder().decode(bytes)) };
}
const context = "underflow-audit-v1-97";
export type AuditPage = {
  org: string;
  rows: {
    seq: string;
    actor: string;
    action: string;
    created: string;
    subject: string | null;
  }[];
};
export async function encryptAudit(page: AuditPage, passphrase: string) {
  const raw = await seal(context, await draftKey(passphrase), page);
  if (raw.length > 4000000) throw Error("Audit page too large.");
  return raw;
}
export async function decryptAudit(
  raw: string,
  passphrase: string,
): Promise<AuditPage> {
  const { value } = await unseal(context, passphrase, raw);
  if (
    typeof value?.org !== "string" ||
    !Array.isArray(value.rows) ||
    value.rows.length > 1000 ||
    value.rows.some(
      (row: AuditPage["rows"][number]) =>
        !row ||
        typeof row.seq !== "string" ||
        typeof row.actor !== "string" ||
        typeof row.action !== "string" ||
        typeof row.created !== "string" ||
        (row.subject !== null && typeof row.subject !== "string"),
    )
  )
    throw Error("Invalid audit page.");
  return value;
}
