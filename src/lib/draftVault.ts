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
  if (raw.length > 250000) throw Error();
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
