import { formatUnits, parseUnits, isAddress, zeroAddress } from "viem";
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

export type Stage = { name: string; percent: number };
export function stagedGrant(
  lines: Line[],
  stages: Stage[],
  days: number,
  now: number,
) {
  const base = schedule("grants", lines, 0, days, 1, now);
  if (
    stages.length < 2 ||
    stages.length > 12 ||
    lines.length * stages.length > 100 ||
    stages.some(
      (s) =>
        typeof s.name !== "string" ||
        !s.name.trim() ||
        s.name.length > 60 ||
        !Number.isInteger(s.percent) ||
        s.percent < 1,
    ) ||
    new Set(stages.map((s) => s.name.trim().toLowerCase())).size !==
      stages.length ||
    stages.reduce((n, s) => n + s.percent, 0) !== 100
  )
    throw Error(
      "Use 2–12 unique milestones with whole percentages totaling 100 and up to 100 openings.",
    );
  const distributed = lines.map(() => 0n);
  return {
    total: base.total,
    openings: stages.flatMap((stage, i) =>
      base.openings.map((r, j) => {
        const units = parseUnits(r.amount, 6);
        const part =
          i === stages.length - 1
            ? units - distributed[j]
            : (units * BigInt(stage.percent)) / 100n;
        if (!part) throw Error("Allocation too small for these milestones.");
        distributed[j] += part;
        return { ...r, amount: formatUnits(part, 6), period: i + 1 };
      }),
    ),
  };
}
export function cliffVesting(
  lines: Line[],
  start: number,
  days: number,
  percent: number,
  now: number,
) {
  if (!start || !Number.isInteger(percent) || percent < 1 || percent > 100)
    throw Error("Set a future cliff and a whole percentage from 1 to 100.");
  const base = schedule("grants", lines, start, days, 1, now);
  return {
    total: base.total,
    openings: base.openings.flatMap((r) => {
      const units = parseUnits(r.amount, 6),
        first = (units * BigInt(percent)) / 100n;
      if (!first) throw Error("Allocation too small for the cliff.");
      const tranche = { ...r, amount: formatUnits(first, 6), seconds: 60 };
      if (units === first) return [tranche];
      if (start + 60 > now + 3153600000)
        throw Error("Cliff exceeds the scheduling window.");
      return [
        tranche,
        {
          ...r,
          period: 2,
          start: start + 60,
          amount: formatUnits(units - first, 6),
        },
      ];
    }),
  };
}
