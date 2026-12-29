import { createHmac, timingSafeEqual } from "node:crypto";
export function verifyEvent(
  body: string,
  timestamp: string,
  signature: string,
  secret: string,
  now = Math.floor(Date.now() / 1000),
) {
  if (
    secret.length < 32 ||
    !Number.isSafeInteger(now) ||
    !/^\d{10}$/.test(timestamp) ||
    Math.abs(now - Number(timestamp)) > 300 ||
    !/^v1=[0-9a-f]{64}$/.test(signature)
  )
    throw Error("Invalid webhook headers");
  const mac = createHmac("sha256", secret)
    .update(timestamp + "." + body)
    .digest();
  if (!timingSafeEqual(mac, Buffer.from(signature.slice(3), "hex")))
    throw Error("Invalid signature");
  const event = JSON.parse(body);
  if (
    event?.version !== 1 ||
    typeof event.id !== "string" ||
    !/^\d+$/.test(event.id) ||
    typeof event.type !== "string" ||
    !Number.isFinite(Date.parse(event.created))
  )
    throw Error("Invalid event");
  return event as { id: string; type: string; created: string; version: 1 };
}
