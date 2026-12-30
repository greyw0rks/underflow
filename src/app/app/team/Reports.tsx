"use client";
import { useEffect, useRef, useState } from "react";
import { formatUnits } from "viem";
import { Download, Eye, EyeOff } from "lucide-react";
import type {
  Report,
  ReportRow,
  Amounts,
  ReportFilter,
} from "@/lib/teamReport";
import { notice } from "@/lib/wallet";

const labels: Record<string, string> = {
  "awaiting votes": "Awaiting votes",
  approved: "Ready for release",
  authorized: "Authorized without receipt",
  treasury: "Treasury authorized",
  pending: "Receipt pending",
  opened: "Opening matched",
  mismatch: "Receipt mismatch",
  reverted: "Transaction reverted",
  expired: "Expired",
  rejected: "Rejected",
  cancelled: "Cancelled",
  superseded: "Policy changed",
};
const money = (n: string) => formatUnits(BigInt(n), 6);
function csv(data: Report) {
  const contents = [
    "created_utc,category,current_status,requests",
    ...data.rows.map((r) => [r.day, r.category, r.status, r.count].join(",")),
  ].join("\r\n");
  const url = URL.createObjectURL(
    new Blob([contents], { type: "text/csv;charset=utf-8" }),
  );
  const a = document.createElement("a");
  a.href = url;
  a.download = "underflow-" + data.scope + "-" + data.since + ".csv";
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}
function activity(report: Report) {
  const span = report.days === 7 ? 1 : report.days === 30 ? 5 : 10;
  const since = Date.parse(report.since);
  const day = 86400000;
  const date = (offset: number) =>
    new Date(since + offset * day).toLocaleDateString("en", {
      month: "short",
      day: "numeric",
      timeZone: "UTC",
    });
  const buckets = Array.from({ length: report.days / span }, (_, i) => ({
    label:
      date(i * span) + (span === 1 ? "" : " – " + date((i + 1) * span - 1)),
    count: 0,
  }));
  for (const row of report.rows)
    buckets[Math.floor((Date.parse(row.day) - since) / day / span)].count +=
      row.count;
  return buckets;
}
function counts(
  rows: ReportRow[],
  matches: (r: ReportRow) => boolean = () => true,
) {
  return rows.reduce((n, r) => n + (matches(r) ? r.count : 0), 0);
}
export function Reports({
  wallet,
  org,
  post,
}: {
  wallet: string;
  org: string;
  post: <T>(action: string, fields: Record<string, unknown>) => Promise<T>;
}) {
  const [days, period] = useState(30),
    [scope, choose] = useState<ReportFilter["scope"]>("all");
  const [report, show] = useState<Report>(),
    [totals, reveal] = useState<Amounts>(),
    [busy, wait] = useState(false),
    [message, say] = useState("");
  const generation = useRef(0);
  useEffect(() => {
    const clear = () => {
      if (document.hidden) {
        generation.current++;
        reveal(undefined);
        wait(false);
        say("");
      }
    };
    document.addEventListener("visibilitychange", clear);
    return () => {
      generation.current++;
      document.removeEventListener("visibilitychange", clear);
    };
  }, []);
  useEffect(() => {
    if (totals) {
      const timer = setTimeout(() => {
        reveal(undefined);
        say("Totals hidden.");
      }, 30000);
      return () => clearTimeout(timer);
    }
  }, [totals]);
  function reset() {
    generation.current++;
    show(undefined);
    reveal(undefined);
    say("");
    wait(false);
  }
  async function load(action: "report" | "reportAmounts" | "exportReport") {
    const key = ++generation.current;
    wait(true);
    say("Preparing report…");
    reveal(undefined);
    try {
      const data = await post<Report | Amounts>(action, {
        wallet,
        org,
        days,
        scope,
      });
      if (generation.current !== key || document.hidden) return;
      if ("requested" in data) {
        reveal(data);
        say("Totals visible for 30 seconds.");
        return;
      }
      show(data);
      if (action === "exportReport") csv(data);
      say(
        action === "exportReport"
          ? "Counts downloaded."
          : counts(data.rows) +
              (counts(data.rows) === 1 ? " request" : " requests") +
              " in this period.",
      );
    } catch (error) {
      if (generation.current === key) {
        show(undefined);
        say(notice(error));
      }
    } finally {
      if (generation.current === key) wait(false);
    }
  }
  const rows = report?.rows || [];
  const bars = report ? activity(report) : [];
  const peak = Math.max(1, ...bars.map((b) => b.count));
  const total = counts(rows);
  const payroll = counts(
    rows,
    (r) => r.category === "Scheduled payroll" || r.category === "Recurring",
  );
  return (
    <section className="tm-report" aria-labelledby="reports-heading">
      <h3 id="reports-heading">Payment reports</h3>
      <p>
        Review requests by creation date and current status. Payroll includes
        scheduled and recurring requests. Dates use UTC.
      </p>
      <form
        className="tm-form"
        onSubmit={(e) => {
          e.preventDefault();
          if (!busy) void load("report");
        }}
      >
        <label>
          Report period
          <select
            value={days}
            onChange={(e) => {
              reset();
              period(Number(e.target.value));
            }}
          >
            {[7, 30, 90].map((d) => (
              <option key={d} value={d}>
                Last {d} days
              </option>
            ))}
          </select>
        </label>
        <label>
          Request type
          <select
            value={scope}
            onChange={(e) => {
              reset();
              choose(e.target.value as ReportFilter["scope"]);
            }}
          >
            <option value="all">All requests</option>
            <option value="payroll">Payroll only</option>
          </select>
        </label>
        <button className="tm-primary" aria-disabled={busy}>
          {report ? "Refresh report" : "Run report"}
        </button>
      </form>
      <p role="status">{message}</p>
      {report && (
        <>
          <p>
            From {report.since} through{" "}
            {report.asOf.slice(0, 16).replace("T", " ")} UTC
          </p>
          <dl className="tm-stats">
            {[
              ["Requests", total],
              scope === "payroll"
                ? [
                    "Scheduled runs",
                    counts(rows, (r) => r.category === "Scheduled payroll"),
                  ]
                : ["Payroll requests", payroll],
              [
                "Ready for release",
                counts(rows, (r) => r.status === "approved"),
              ],
              [
                "Receipts to review",
                counts(rows, (r) =>
                  ["authorized", "pending", "mismatch", "reverted"].includes(
                    r.status,
                  ),
                ),
              ],
            ].map(([k, v]) => (
              <div key={k}>
                <dt>{k}</dt>
                <dd>{v}</dd>
              </div>
            ))}
          </dl>
          <h4>Payroll schedule</h4>
          <dl className="tm-breakdown">
            <div>
              <dt>Active schedules now</dt>
              <dd>{report.active}</dd>
            </div>
            <div>
              <dt>Next run due within 7 days</dt>
              <dd>{report.upcoming}</dd>
            </div>
            <div>
              <dt>Skipped periods recorded in range</dt>
              <dd>{report.skipped}</dd>
            </div>
          </dl>
          {total > 0 ? (
            <>
              <h4>Request volume</h4>
              <ol className="tm-bars" aria-label="Requests by creation date">
                {bars.map((b) => (
                  <li key={b.label}>
                    <span>{b.label}</span>
                    <span aria-hidden="true">
                      <i style={{ width: (100 * b.count) / peak + "%" }} />
                    </span>
                    <b>{b.count}</b>
                  </li>
                ))}
              </ol>
              {scope === "all" && (
                <>
                  <h4>Request types</h4>
                  <dl className="tm-breakdown">
                    {["Scheduled payroll", "Recurring", "Batch", "Grants"].map(
                      (k) => (
                        <div key={k}>
                          <dt>{k}</dt>
                          <dd>{counts(rows, (r) => r.category === k)}</dd>
                        </div>
                      ),
                    )}
                  </dl>
                </>
              )}
              <h4>Current status</h4>
              <dl className="tm-breakdown">
                {Object.entries(labels).map(([k, label]) => {
                  const n = counts(rows, (r) => r.status === k);
                  return n ? (
                    <div key={k}>
                      <dt>{label}</dt>
                      <dd>{n}</dd>
                    </div>
                  ) : null;
                })}
              </dl>
              <p>
                Authorizations consume limits. A matched opening confirms public
                terms only. Check private funding, withdrawals and refunds in
                Approvals → Execution history.
              </p>
            </>
          ) : (
            <p>No requests match these filters.</p>
          )}
          <button
            aria-expanded={!!totals}
            disabled={busy}
            onClick={() => {
              if (totals) {
                reveal(undefined);
                say("");
              } else void load("reportAmounts");
            }}
          >
            {totals ? (
              <>
                <EyeOff aria-hidden="true" size={16} />
                Hide totals
              </>
            ) : (
              <>
                <Eye aria-hidden="true" size={16} />
                Show test-token totals
              </>
            )}
          </button>
          {totals && (
            <div className="tm-totals">
              <h4>cUSDCMock · BSC testnet</h4>
              <p>
                Requested across all statuses · {money(totals.requested)}
                <br />
                Authorized from these requests · {money(totals.authorized)}
              </p>
              <p>
                Team-wide allowance used today (UTC) · {money(totals.today)}
                {totals.cap
                  ? " of " + money(totals.cap)
                  : " · no limit configured"}
              </p>
            </div>
          )}
          <h4>Export request counts</h4>
          <p>
            Download a fresh CSV grouped by UTC date, type and status. Counts
            only. Team access and exports are logged.
          </p>
          <button
            disabled={busy || !total}
            onClick={() => void load("exportReport")}
          >
            <Download aria-hidden="true" size={16} />
            Download counts CSV
          </button>
        </>
      )}
    </section>
  );
}
