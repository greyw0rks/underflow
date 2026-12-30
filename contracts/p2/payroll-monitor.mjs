import { pathToFileURL } from "node:url";
export function alerts(result) {
  if (result.standby === true) return ["standby"];
  if (
    !["overdue", "skipped", "expired", "backlog", "backup"].every(
      (k) => typeof result[k] === "boolean",
    ) ||
    !["created", "missed", "verified", "failedTeams", "failures"].every(
      (k) => Number.isSafeInteger(result[k]) && result[k] >= 0,
    )
  )
    throw Error("Malformed worker response");
  return [
    "overdue",
    "skipped",
    "expired",
    "backlog",
    "missed",
    "failedTeams",
    "failures",
  ].filter((k) => result[k]);
}
if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  const { readFileSync, appendFileSync } = await import("node:fs");
  const result = JSON.parse(readFileSync(process.argv[2], "utf8"));
  const reasons = alerts(result);
  if (result.standby) {
    console.log("Recent worker check. Backup stays idle.");
    appendFileSync(process.env.GITHUB_OUTPUT, "standby=true\n");
  } else {
    console.log(result.backup ? "Backup worker ran" : "Primary worker ran");
    if (reasons.length) {
      console.error("Payroll review needed", reasons.join(", "));
      process.exitCode = 1;
    }
  }
}
