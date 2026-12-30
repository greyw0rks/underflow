"use client";
import { recoverBatchHash } from "@/lib/program";
import { paymentReview } from "@/lib/paymentReview";
import { Reserve } from "./Reserve";
import Link from "next/link";
import { useState, useEffect } from "react";
import { api } from "../../../../sdk/index";
type Receipt = {
  signers?: string[];
  id: string;
  cycle?: string;
  maker: string;
  status: string;
  program: string;
  start: string;
  created: string;
  tx?: string;
  streams?: string[];
  checked?: string;
};
type Ledger = {
  rows: Receipt[];
  lastTick?: string;
  missed: { created: string; subject: string }[];
  grants: { award: string; label: string; sponsor: string }[];
};
const date = (t: string) => new Date(t).toLocaleString();
const short = (s: string) => s.slice(0, 8);
export function History({
  call,
  run,
  account,
}: {
  call: <T>(action: string, fields?: Record<string, unknown>) => Promise<T>;
  run: (task: () => Promise<void>) => Promise<void>;
  account: string;
}) {
  const [data, set] = useState<Ledger>(),
    [filter, select] = useState("all"),
    [states, show] = useState<Record<string, string>>({});
  const [privateStatus, reveal] = useState("");
  useEffect(() => {
    const hide = () => reveal("");
    document.addEventListener("visibilitychange", hide);
    const timer = setTimeout(hide, 30000);
    return () => {
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", hide);
    };
  }, [privateStatus]);
  async function reload() {
    reveal("");
    set(await call<Ledger>("history"));
    show({});
  }
  const rows = data?.rows.filter(
    (r) =>
      filter === "all" ||
      (filter === "payroll"
        ? r.cycle
        : filter === "grants"
          ? !r.cycle && r.program === "grants"
          : r.status === filter),
  );
  return (
    <details>
      <summary>Execution history &amp; grants</summary>
      <p>
        Review the latest 100 requests and 20 missed schedule events. Times use
        this device’s time zone.
      </p>
      <button onClick={() => void run(reload)}>
        {data ? "Refresh history" : "Load history"}
      </button>
      {data && (
        <>
          <p>
            {data.lastTick
              ? "Last payroll worker check · " + date(data.lastTick)
              : "No scheduled check recorded yet."}
          </p>
          {(!data.lastTick ||
            Date.now() - Date.parse(data.lastTick) > 2 * 3600000) && (
            <p role="alert">
              Payroll checks are overdue or unavailable. Refresh Approvals to
              collect due requests and review skipped periods before
              rescheduling.
            </p>
          )}
          {data.rows.some((r) => r.cycle && r.status === "expired") && (
            <p>
              Some payroll requests expired before release. Filter by expired
              and check receipts before replacing a run.
            </p>
          )}
          <label>
            Show requests
            <select value={filter} onChange={(e) => select(e.target.value)}>
              {[
                "all",
                "payroll",
                "grants",
                "awaiting votes",
                "approved",
                "treasury",
                "authorized",
                "pending",
                "opened",
                "mismatch",
                "reverted",
                "expired",
                "rejected",
                "cancelled",
                "superseded",
              ].map((s) => (
                <option key={s}>{s}</option>
              ))}
            </select>
          </label>
          <p>
            Authorization consumes the spending limit. Opened means public terms
            match. Verify private funding and withdrawals in each stream before
            treating it as paid.
          </p>
          {rows?.length === 0 && <p>No matching requests.</p>}
          {rows?.map((r) => (
            <article className="execution" key={r.id}>
              <strong>
                {r.cycle ? "Payroll · " + short(r.cycle) : r.program} ·{" "}
                {r.status}
              </strong>
              <p>
                Request {short(r.id)} · {date(r.created)}
                {Number(r.start) > 0 &&
                  " · starts " +
                    new Date(Number(r.start) * 1000).toLocaleString()}
              </p>
              {r.signers && (
                <Reserve
                  {...{
                    id: r.id,
                    maker: r.maker,
                    signers: r.signers,
                    account,
                    call,
                    run,
                  }}
                />
              )}
              {r.tx && (
                <p>
                  <a href={"https://testnet.bscscan.com/tx/" + r.tx}>
                    Transaction {short(r.tx)} ↗
                  </a>
                  {r.checked && " · checked " + date(r.checked)}
                </p>
              )}
              {r.status === "opened" && r.maker === account && (
                <button
                  onClick={() =>
                    void run(async () => {
                      const group = await call<
                        Parameters<typeof paymentReview>[1]
                      >("reviewFunding", { id: r.id });
                      const result = await paymentReview(account, group);
                      if (!document.hidden) reveal(r.id + result);
                    })
                  }
                >
                  Verify private payments
                </button>
              )}
              {privateStatus.startsWith(r.id) && (
                <p>{privateStatus.slice(r.id.length)}</p>
              )}
              {r.streams?.map((id) => (
                <Link key={id} href={"/app/streams/" + id}>
                  Stream #{id} ↗{" "}
                </Link>
              ))}
              {["authorized", "pending", "reverted", "mismatch"].includes(
                r.status,
              ) && (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    const fields = new FormData(e.currentTarget);
                    const reference = String(fields.get("tx") || "").trim();
                    const batch = fields.has("batch");
                    void run(async () => {
                      const tx = batch
                        ? await recoverBatchHash(account, reference)
                        : reference;
                      if (
                        r.tx &&
                        r.tx.toLowerCase() !== tx.toLowerCase() &&
                        !confirm(
                          "Replace this receipt reference? The original hash remains in the audit journal. No new payment will be sent.",
                        )
                      )
                        return;
                      await call("receipt", { id: r.id, tx });
                      await reload();
                    });
                  }}
                >
                  <label>
                    BSC testnet transaction hash
                    {r.maker === account && " or wallet batch reference"}
                    <input
                      key={r.tx}
                      name="tx"
                      placeholder="0x…"
                      required
                      maxLength={512}
                      pattern={
                        r.maker === account ? undefined : "0x[a-fA-F0-9]{64}"
                      }
                      defaultValue={r.tx}
                      readOnly={!!r.tx && r.maker !== account}
                    />
                  </label>
                  {r.maker === account && (
                    <label>
                      <input type="checkbox" name="batch" /> Resolve a batch
                      reference with my wallet
                    </label>
                  )}
                  <p>
                    After an interruption, check your original wallet history
                    before sending again. Checking a receipt never submits a
                    payment.
                  </p>
                  <button>Check receipt</button>
                </form>
              )}
            </article>
          ))}
          {data.missed.map((m, i) => (
            <p key={i}>
              Missed · {date(m.created)} · schedule{" "}
              {m.subject.replace(" / ", " · periods skipped ")}
            </p>
          ))}
          <h3>Grant milestones</h3>
          <p>
            <Link href="/app/streams/new?preset=grants">
              Schedule a linear grant ↗
            </Link>{" "}
            · <Link href="/app/milestones">Fund a voting milestone ↗</Link>
          </p>
          <p>
            Group awards by grant name. Only the sponsor can link an award.
            Vault votes are independent of team spending limits. Keep private
            terms out of names.
          </p>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const form = e.currentTarget;
              const fields = Object.fromEntries(new FormData(form));
              void run(async () => {
                await call("linkAward", fields);
                form.reset();
                await reload();
              });
            }}
          >
            <label>
              Grant name
              <input name="label" maxLength={60} required />
            </label>
            <label>
              Funded award ID
              <input name="award" pattern="[1-9][0-9]{0,75}" required />
            </label>
            <button>Link milestone</button>
          </form>
          {[...data.grants]
            .sort((a, b) => a.label.localeCompare(b.label))
            .map((g) => (
              <article key={g.award} className="execution">
                <strong>
                  {g.label} · #{g.award}
                </strong>
                <p>
                  {states[g.award] || "Check the vault for the current vote."}
                </p>
                <button
                  onClick={() =>
                    void run(async () => {
                      const v = await api(location.origin).milestone(g.award);
                      show((prev) => ({
                        ...prev,
                        [g.award]:
                          v.state +
                          " · " +
                          v.approvals +
                          "/" +
                          v.quorum +
                          " votes · deadline " +
                          new Date(v.deadline * 1000).toLocaleString(),
                      }));
                    })
                  }
                >
                  Check votes
                </button>
                <Link href={"/app/milestones?id=" + g.award}>
                  Review or settle ↗
                </Link>
              </article>
            ))}
        </>
      )}
    </details>
  );
}
