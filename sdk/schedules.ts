import { parseUnits, isAddress, zeroAddress } from "viem";
export type Program = "grants" | "recurring" | "batch";
export type Line = { recipient: string; amount: string };
export type Opening = Line & {
  start: number;
  seconds: number;
  flags: number;
  period: number;
};
export function schedule(
  program: Program,
  lines: Line[],
  start: number,
  days: number,
  periods: number,
  now: number,
) {
  if (
    !["grants", "recurring", "batch"].includes(program) ||
    !lines.length ||
    lines.length > 50
  )
    throw Error("Choose 1–50 recipients.");
  if (
    ![start, days, periods, now].every(Number.isSafeInteger) ||
    now < 0 ||
    start < 0 ||
    days < 1 ||
    days > 3650 ||
    periods < 1 ||
    periods > 12
  )
    throw Error("Check the schedule.");
  const recurring = program === "recurring";
  if (recurring && (![7, 14, 30].includes(days) || periods < 2 || !start))
    throw Error("Choose a future start and 2–12 payroll periods.");
  if (!recurring && periods !== 1) throw Error("Choose one period.");
  const seconds = program === "batch" ? 60 : days * 86400;
  if (
    start &&
    (start <= now || start + (periods - 1) * seconds > now + 3153600000)
  )
    throw Error("Choose a future start within the contract limit.");
  const unique = new Set<string>();
  let total = 0n;
  for (const l of lines) {
    if (
      !isAddress(l.recipient) ||
      l.recipient === zeroAddress ||
      unique.has(l.recipient.toLowerCase())
    )
      throw Error("Invalid or duplicate recipient.");
    unique.add(l.recipient.toLowerCase());
    if (
      !/^\d{1,14}(\.\d{1,6})?$/.test(l.amount) ||
      parseUnits(l.amount, 6) <= 0n
    )
      throw Error("Invalid amount.");
    total += parseUnits(l.amount, 6) * BigInt(periods);
  }
  if (total >= 2n ** 64n || lines.length * periods > 100)
    throw Error(
      "Reduce the allocation or split into runs of 100 streams or fewer.",
    );
  const openings: Opening[] = [];
  for (let i = 0; i < periods; i++)
    for (const line of lines)
      openings.push({
        ...line,
        period: i + 1,
        start: start + i * seconds,
        seconds,
        flags: recurring ? 2 : 0,
      });
  return { openings, total };
}
