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
// The API reports the age of the PREVIOUS heartbeat. A successful idle
// catch-up has already committed a fresh worker_runs row before responding.
export function classify(result) {
  const reasons = alerts(result);
  const recovered = reasons.length === 1 && reasons[0] === "overdue" &&
    result.created === 0 && result.verified === 0;
  return { recovered, failures: recovered ? [] : reasons };
}
if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  const { readFileSync, appendFileSync } = await import("node:fs");
  const result = JSON.parse(readFileSync(process.argv[2], "utf8"));
  const { recovered, failures: reasons } = classify(result);
  if (result.standby) {
    console.log("Recent worker check. Backup stays idle.");
    appendFileSync(process.env.GITHUB_OUTPUT, "standby=true\n");
  } else {
    console.log(result.backup ? "Backup worker ran" : "Primary worker ran");
    if (recovered)
      console.log("::warning title=Payroll heartbeat recovered::Previous check was over two hours ago. The worker completed without pending alerts or payroll changes.");
    if (reasons.length) {
      console.error("Payroll review needed", reasons.join(", "));
      process.exitCode = 1;
    }
  }
}
