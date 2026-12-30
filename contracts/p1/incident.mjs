import { execFileSync } from "node:child_process";
import { pathToFileURL } from "node:url";
const healthTitle = "[Underflow] Live testnet health check failing";
const healthMarker = "<!-- underflow-monitor-v1 -->";
export function incident(status, issues, run, payroll = false) {
  const title = payroll ? "[Underflow] Payroll needs review" : healthTitle;
  const marker = payroll ? "<!-- underflow-payroll-v1 -->" : healthMarker;
  const open = issues.find(
    (i) =>
      i.title === title &&
      !i.pull_request &&
      i.user?.login === "github-actions[bot]" &&
      i.body?.startsWith(marker),
  );
  if (status === "success")
    return open
      ? {
          method: "PATCH",
          path: "/" + open.number,
          fields: {
            state: "closed",
            state_reason: "completed",
            body: open.body + "\n\nRecovered in " + run,
          },
        }
      : null;
  if (status !== "failure" || open) return null;
  return {
    method: "POST",
    path: "",
    fields: {
      title,
      body: payroll
        ? marker +
          "\nInspect the [worker run](" +
          run +
          ") and Team → Approvals → Execution history. Check skipped cycles, expired approvals and existing receipts before rescheduling. A new run cannot release funds. This issue closes after a healthy worker run with no recent missed periods."
        : marker +
          "\nThe Render dashboard or its indexed testnet data failed two checks. Inspect the [workflow log](" +
          run +
          ") and the [operations guide](../blob/main/P1.md). This issue closes after a successful check.",
    },
  };
}
if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  const repo = process.env.GITHUB_REPOSITORY;
  const run =
    "https://github.com/" + repo + "/actions/runs/" + process.env.GITHUB_RUN_ID;
  const path = "repos/" + repo + "/issues";
  const gh = (...args) =>
    execFileSync("gh", ["api", ...args], { encoding: "utf8" });
  const issues = gh(
    "--paginate",
    path + "?state=open&creator=github-actions%5Bbot%5D&per_page=100",
    "--jq",
    ".[] | @json",
  )
    .split("\n")
    .filter(Boolean)
    .map((line) => JSON.parse(line));
  const change = incident(
    process.argv[2],
    issues,
    run,
    process.argv[3] === "payroll",
  );
  if (change) {
    gh(
      "--method",
      change.method,
      path + change.path,
      ...Object.entries(change.fields).flatMap(([k, v]) => ["-f", k + "=" + v]),
    );
    console.log(
      change.method === "POST" ? "Incident opened" : "Incident closed",
    );
  } else console.log("No incident state change");
}
