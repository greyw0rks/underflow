import { formatUnits } from "viem";
import { parsePayroll, payroll } from "../../sdk/index";
import { schedule, type Program } from "../../sdk/schedules";

export type Draft = {
  csv: string;
  program: Program;
  start: number;
  days: number;
  periods: number;
};
export function teamPlan(draft: Draft, sender: string) {
  const { csv, program, start, days, periods } = draft;
  if (typeof csv !== "string" || (program === "batch" && days !== 1))
    throw Error("Check the plan.");
  const lines = payroll(parsePayroll(csv), sender).items.map(
    ({ recipient, units }) => ({ recipient, amount: formatUnits(units, 6) }),
  );
  const result = schedule(
    program,
    lines,
    start,
    days,
    periods,
    Math.floor(Date.now() / 1000),
  );
  if (result.openings.length > 8)
    throw Error("Split the plan into requests of up to eight openings.");
  return {
    ...result,
    draft: {
      program,
      start,
      days,
      periods,
      csv: lines.map((l) => l.recipient + "," + l.amount).join("\n"),
    },
  };
}
