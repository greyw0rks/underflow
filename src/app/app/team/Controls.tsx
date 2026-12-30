"use client";
import { encryptAudit, decryptAudit } from "../../../../sdk/envelope";
import { History } from "./History";
import { useEffect, useRef, useState } from "react";
import { formatUnits, type Address } from "viem";
import { teamPlan, type Draft } from "@/lib/teamPlan";
import {
  submit,
  teamOperator,
  reconcileProgram,
  type Submission,
} from "@/lib/program";
import { WalletNotice, notice } from "@/lib/wallet";

type Row = {
  cycle?: string;
  id: string;
  maker: string;
  votes: number;
  voted: boolean;
  expires: string;
  fingerprint: string;
};
type Board = {
  cycles: {
    id: string;
    maker: string;
    starts: string;
    days: number;
    remaining: number;
  }[];
  policy?: {
    treasury: boolean;
    quorum: number;
    daily: string;
    per_plan: string;
    revision: number;
  };
  spent?: string;
  rows: Row[];
};
type Journal = {
  localFile?: boolean;
  rows: {
    seq: string;
    actor: string;
    subject: string | null;
    action: string;
    created: string;
  }[];
  more: boolean;
};
const money = (v: string) => formatUnits(BigInt(v), 6);
const initial: Draft = {
  csv: "",
  start: 0,
  program: "batch",
  days: 1,
  periods: 1,
};
export function Controls({
  org,
  role,
  account,
  post,
}: {
  org: string;
  role: string;
  account: Address;
  post: <T>(action: string, fields: Record<string, unknown>) => Promise<T>;
}) {
  const [board, set] = useState<Board>(),
    [message, say] = useState(""),
    [busy, wait] = useState(false);
  const [repeat, repeats] = useState(false),
    [runs, setRuns] = useState("4");
  const [draft, edit] = useState(initial),
    [date, when] = useState("");
  const [review, show] = useState<{
      row: Row;
      plan: ReturnType<typeof teamPlan>;
    }>(),
    [journal, page] = useState<Journal>();
  const [pending, track] = useState<{
      id: string;
      ticket: Submission;
      plan: ReturnType<typeof teamPlan>;
    }>(),
    [receipt, save] = useState("");
  const password = useRef<HTMLInputElement>(null),
    repeatPassword = useRef<HTMLInputElement>(null);
  const [before, older] = useState<string>();
  const admin = role === "owner" || role === "admin";
  const alive = useRef(true),
    working = useRef(false);
  const policy = board?.policy;
  const call = <T,>(action: string, fields: Record<string, unknown> = {}) =>
    post<T>(action, { org, wallet: account, ...fields });
  async function refresh() {
    const data = await call<Board>("approvals");
    set(data);
    show(undefined);
  }
  async function run(task: () => Promise<void>) {
    if (working.current) return;
    working.current = true;
    wait(true);
    say("");
    try {
      await task();
    } catch (e) {
      say(notice(e));
      show(undefined);
    } finally {
      working.current = false;
      wait(false);
    }
  }
  useEffect(() => {
    alive.current = true;
    const conceal = () => {
      if (document.hidden) {
        show(undefined);
        page(undefined);
        if (password.current) password.current.value = "";
        if (repeatPassword.current) repeatPassword.current.value = "";
      }
    };
    document.addEventListener("visibilitychange", conceal);
    return () => {
      alive.current = false;
      document.removeEventListener("visibilitychange", conceal);
    };
  }, []);
  function mutate(
    action: string,
    fields: Record<string, unknown>,
    msg: string,
  ) {
    void run(async () => {
      await call(action, fields);
      say(msg);
      await refresh();
    });
  }
  function audit(download: boolean, cursor?: string) {
    void run(async () => {
      const pass = password.current?.value || "";
      if (
        download &&
        (pass.length < 12 || pass !== repeatPassword.current?.value)
      )
        throw new WalletNotice(
          "Use matching passphrases of at least 12 characters.",
        );
      const data = await call<Journal>(download ? "exportAudit" : "audit", {
        before: cursor,
      });
      if (!alive.current || document.hidden) return;
      if (!download) {
        page(data);
        return;
      }
      const ciphertext = await encryptAudit({ org, rows: data.rows }, pass);
      if (password.current) password.current.value = "";
      if (repeatPassword.current) repeatPassword.current.value = "";
      if (!alive.current || document.hidden) return;
      const a = document.createElement("a");
      const url = URL.createObjectURL(
        new Blob([ciphertext], {
          type: "application/octet-stream",
        }),
      );
      a.href = url;
      a.download = "underflow-audit-" + Date.now() + ".ufaudit";
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 10000);
      older(data.more ? data.rows.at(-1)?.seq : undefined);
      say(
        data.rows.length +
          " audit entries encrypted. Keep your passphrase separately.",
      );
    });
  }
  return (
    <fieldset disabled={busy} className="govern">
      <h2>Team payments</h2>
      <p>
        Approval applies only to requests released here. Personal streams and
        direct wallet transfers are independent. Test data only.
      </p>
      <button onClick={() => void run(refresh)}>
        {board ? "Refresh requests" : "Load requests and limits"}
      </button>
      <History call={call} run={run} account={account} />
      {board && (
        <>
          {policy ? (
            <p>
              Up to {money(policy.per_plan)} cUSDCMock per plan ·{" "}
              {money(policy.daily)} per UTC day · {policy.quorum} independent
              approval{policy.quorum === 1 ? "" : "s"} required.{" "}
              {board.spent && money(board.spent) + " released today."}
            </p>
          ) : (
            <p>
              The owner must set spending limits before anyone can request
              payment.
            </p>
          )}
          {role === "owner" && (
            <details open={!policy}>
              <summary>Spending policy</summary>
              <form
                key={policy?.revision}
                onSubmit={(e) => {
                  e.preventDefault();
                  const f = new FormData(e.currentTarget);
                  if (
                    confirm(
                      "Save limits and invalidate all open requests? Today's released amount still counts.",
                    )
                  )
                    mutate(
                      "policy",
                      {
                        treasury: f.has("treasury"),
                        limit: f.get("limit"),
                        daily: f.get("daily"),
                        quorum: Number(f.get("quorum")),
                      },
                      "Policy saved.",
                    );
                }}
              >
                <label>
                  Per plan · cUSDCMock
                  <input
                    required
                    name="limit"
                    inputMode="decimal"
                    defaultValue={policy && money(policy.per_plan)}
                  />
                </label>
                <label>
                  Daily · cUSDCMock
                  <input
                    required
                    name="daily"
                    inputMode="decimal"
                    defaultValue={policy && money(policy.daily)}
                  />
                </label>
                <label>
                  Other owners or admins required
                  <select name="quorum" defaultValue={policy?.quorum || 1}>
                    <option>1</option>
                    <option>2</option>
                  </select>
                </label>
                <label>
                  <input
                    name="treasury"
                    type="checkbox"
                    defaultChecked={policy?.treasury}
                  />
                  Require two onchain treasury votes
                </label>
                <p>
                  Choose two reviewers above. Deposits stay locked until both
                  reviewers vote again onchain. Each permanently gains access to
                  funded amounts. No cancellation after activation. Existing
                  deposits keep their original signers.
                </p>
                <button>Save policy</button>
              </form>
            </details>
          )}
          {policy && (
            <>
              <details>
                <summary>New payment request</summary>
                {policy.treasury ? (
                  <p>
                    Treasury · up to eight locked payments in one deposit. Leave
                    enough time before the start for two onchain votes. Use
                    scheduled requests for recurring payroll.
                  </p>
                ) : (
                  <p>
                    One opening per recipient per period, up to eight. Multiple
                    openings require an atomic wallet. One recipient works with
                    a standard wallet.
                  </p>
                )}
                <label>
                  <input
                    type="checkbox"
                    checked={repeat}
                    onChange={(e) => {
                      repeats(e.target.checked);
                      edit({
                        ...draft,
                        program: e.target.checked ? "grants" : "batch",
                        days: e.target.checked ? 14 : 1,
                        periods: 1,
                      });
                    }}
                  />{" "}
                  Automate payroll requests
                </label>
                {repeat ? (
                  <>
                    <p>
                      Each run creates a separate locked linear payroll request
                      up to 24 hours before its start. Repeat every 7, 14 or 30
                      days. Reviewers and your wallet must authorize each run
                      before the start. Missed periods are skipped.
                    </p>
                    <label>
                      Number of runs
                      <input
                        type="number"
                        min="2"
                        max="12"
                        value={runs}
                        onChange={(e) => setRuns(e.target.value)}
                      />
                    </label>
                  </>
                ) : (
                  <>
                    <label>
                      Schedule
                      <select
                        value={draft.program}
                        onChange={(e) => {
                          const program = e.target.value as Draft["program"];
                          edit({
                            ...draft,
                            program,
                            periods: program === "recurring" ? 2 : 1,
                            days: program === "batch" ? 1 : 14,
                          });
                        }}
                      >
                        <option value="batch">Payment · 60 seconds</option>
                        <option value="grants">
                          Payroll or grant · fixed linear
                        </option>
                        {!policy.treasury && (
                          <option value="recurring">
                            Recurring payroll · cancelable
                          </option>
                        )}
                      </select>
                    </label>
                  </>
                )}
                <label>
                  One wallet,amount per line · cUSDCMock per period
                  <textarea
                    rows={4}
                    autoComplete="off"
                    value={draft.csv}
                    onChange={(e) => edit({ ...draft, csv: e.target.value })}
                  />
                </label>
                {draft.program !== "batch" && (
                  <label>
                    Days per period{" "}
                    {draft.program === "recurring" ? "(7, 14 or 30)" : ""}
                    <input
                      type="number"
                      min="1"
                      value={draft.days}
                      onChange={(e) =>
                        edit({ ...draft, days: Number(e.target.value) })
                      }
                    />
                  </label>
                )}
                {draft.program === "recurring" && (
                  <label>
                    Periods (2–8)
                    <input
                      type="number"
                      value={draft.periods}
                      onChange={(e) =>
                        edit({ ...draft, periods: Number(e.target.value) })
                      }
                    />
                  </label>
                )}
                <label>
                  Local start ·{" "}
                  {repeat || draft.program === "recurring"
                    ? "required"
                    : "optional"}
                  <input
                    type="datetime-local"
                    value={date}
                    onChange={(e) => when(e.target.value)}
                  />
                </label>
                <p>
                  The team database stores addresses and amounts for you and
                  team owners and admins. Requests expire after 24 hours.
                </p>
                <button
                  className="tm-primary"
                  onClick={() =>
                    void run(async () => {
                      let plan;
                      try {
                        plan = teamPlan(
                          {
                            ...draft,
                            start: date ? Date.parse(date) / 1000 : 0,
                          },
                          account,
                        );
                      } catch (e) {
                        say((e as Error).message);
                        return;
                      }
                      if (
                        !confirm(
                          "Share " +
                            plan.openings.length +
                            " openings totalling " +
                            money(String(plan.total)) +
                            (repeat
                              ? " cUSDCMock per run for " + runs + " requests?"
                              : " cUSDCMock with team reviewers?"),
                        )
                      )
                        return;
                      await call(repeat ? "schedulePayroll" : "propose", {
                        runs: Number(runs),
                        draft: plan.draft,
                        revision: policy.revision,
                      });
                      edit(initial);
                      when("");
                      say(
                        repeat ? "Payroll scheduled." : "Requested approval.",
                      );
                      repeats(false);
                      await refresh();
                    })
                  }
                >
                  {repeat ? "Schedule payroll" : "Request approval"}
                </button>
              </details>
              {board.cycles.map((c) => (
                <div key={c.id} className="tm-row">
                  <div>
                    <strong>
                      Payroll every {c.days} days · {c.remaining} upcoming
                    </strong>
                    <p>
                      {c.id} · {c.maker} · Next start{" "}
                      {new Date(c.starts).toLocaleString()}
                    </p>
                  </div>
                  <button
                    onClick={() => {
                      if (
                        confirm(
                          "Stop future runs and cancel open requests for this schedule? Released payments are unaffected.",
                        )
                      )
                        mutate("stopPayroll", { id: c.id }, "Payroll stopped.");
                    }}
                  >
                    Stop schedule
                  </button>
                </div>
              ))}
              <h3>Open requests · {board.rows.length}</h3>
              {board.rows.map((row) => (
                <div key={row.id} className="tm-row">
                  <div>
                    <strong>
                      {row.maker === account ? "Your request" : row.maker}
                    </strong>
                    <p>
                      {row.cycle && "Scheduled payroll · "}
                      {row.id} · {row.votes}/{policy.quorum} approvals · Expires{" "}
                      {new Date(row.expires).toLocaleString()}
                    </p>
                  </div>
                  <button
                    onClick={() =>
                      void run(async () => {
                        const data = await call<{
                          draft: Draft;
                          fingerprint: string;
                        }>("review", { id: row.id });
                        if (
                          data.fingerprint !== row.fingerprint ||
                          document.hidden
                        )
                          return;
                        try {
                          show({ row, plan: teamPlan(data.draft, row.maker) });
                        } catch {
                          say(
                            "Start time passed. Cancel or reject and reschedule.",
                          );
                        }
                      })
                    }
                  >
                    Review plan
                  </button>
                  {(row.maker === account || admin) && (
                    <button
                      onClick={() => {
                        if (confirm("Close this payment request?"))
                          mutate(
                            row.maker === account ? "cancelPlan" : "reject",
                            { id: row.id },
                            "Request closed.",
                          );
                      }}
                    >
                      {row.maker === account ? "Cancel request" : "Reject"}
                    </button>
                  )}
                </div>
              ))}
              {review && (
                <div className="allocation">
                  <strong>
                    {review.row.id} · {review.plan.draft.program} ·{" "}
                    {money(String(review.plan.total))} cUSDCMock
                  </strong>
                  <p>
                    Sender {review.row.maker} ·{" "}
                    {review.plan.draft.program === "recurring"
                      ? "Cancelable"
                      : "Locked"}{" "}
                    · Linear accrual
                  </p>
                  {review.plan.openings.map((r, i) => (
                    <p key={i}>
                      {r.recipient} · {r.amount} ·{" "}
                      {r.start
                        ? new Date(r.start * 1000).toISOString()
                        : "On confirmation"}{" "}
                      · {r.seconds} s
                    </p>
                  ))}
                  <button onClick={() => show(undefined)}>Hide details</button>
                  {admin &&
                    review.row.maker !== account &&
                    !review.row.voted && (
                      <button
                        className="tm-primary"
                        onClick={() => {
                          if (
                            confirm(
                              "Approve these exact allocations and terms?",
                            )
                          )
                            mutate(
                              "approve",
                              {
                                id: review.row.id,
                                fingerprint: review.row.fingerprint,
                              },
                              "Approval recorded.",
                            );
                        }}
                      >
                        Approve plan
                      </button>
                    )}
                  {review.row.maker === account &&
                    review.row.votes >= policy.quorum &&
                    policy.treasury && (
                      <button
                        onClick={() => {
                          if (
                            confirm(
                              "Consume the spending authorization? Then open Execution history to deposit before expiry. Both reviewers must vote again onchain.",
                            )
                          )
                            mutate(
                              "reserve",
                              {
                                id: review.row.id,
                                fingerprint: review.row.fingerprint,
                              },
                              "Authorized. Load execution history to reserve payroll.",
                            );
                        }}
                      >
                        Authorize treasury deposit
                      </button>
                    )}
                  {review.row.maker === account &&
                    review.row.votes >= policy.quorum &&
                    !policy.treasury &&
                    !pending && (
                      <>
                        <p>
                          Authorize Next first. Releasing consumes the daily
                          allowance even if signing fails. Reconcile any
                          uncertain submission in your wallet before requesting
                          again.
                        </p>
                        <button
                          onClick={() =>
                            void run(async () =>
                              say(
                                "Check authorization receipt in your wallet · " +
                                  (await teamOperator(account, true)),
                              ),
                            )
                          }
                        >
                          Authorize escrow
                        </button>
                        <button
                          className="tm-primary"
                          onClick={() =>
                            void run(async () => {
                              const { row, plan } = review;
                              let released = false;
                              try {
                                const ticket = await submit(
                                  account,
                                  plan.openings,
                                  () => alive.current,
                                  async () => {
                                    await call("release", {
                                      id: row.id,
                                      fingerprint: row.fingerprint,
                                    });
                                    released = true;
                                  },
                                );
                                track({ ticket, plan, id: row.id });
                                if (ticket.kind === "single")
                                  await call("receipt", {
                                    id: row.id,
                                    tx: ticket.ref,
                                  });
                                say(
                                  "Submitted. Save the reference and verify the receipt.",
                                );
                              } catch (e) {
                                say(
                                  (released ? "Authorization consumed. " : "") +
                                    notice(e),
                                );
                              } finally {
                                show(undefined);
                                set(undefined);
                              }
                            })
                          }
                        >
                          Release and sign
                        </button>
                      </>
                    )}
                </div>
              )}
            </>
          )}
        </>
      )}
      {pending && (
        <>
          <p>Wallet reference · {pending.ticket.ref}</p>
          <button
            onClick={() =>
              void run(async () => {
                const results = await reconcileProgram(
                  account,
                  pending.plan.openings,
                  pending.ticket,
                );
                save(
                  results.map((r) => "#" + r.id + " · " + r.hash).join(" / "),
                );
                if (pending.ticket.kind === "batch")
                  await call("receipt", {
                    id: pending.id,
                    tx: results[0].hash,
                  });
                track(undefined);
                say(
                  "Terms verified. Check each funded amount and revoke the operator.",
                );
              })
            }
          >
            Check receipt
          </button>
        </>
      )}
      {receipt && <p>{receipt}</p>}
      <button
        onClick={() =>
          void run(async () =>
            say(
              "Check revocation in your wallet · " +
                (await teamOperator(account, false)),
            ),
          )
        }
      >
        Revoke operator
      </button>
      {admin && (
        <>
          <h3>Audit journal</h3>
          <p>
            Owners and admins can read this journal. Reads and exports are
            logged. Downloads are encrypted on this device and exclude
            allocations. Lost passphrases cannot be recovered.
          </p>
          <button onClick={() => audit(false)}>View latest</button>
          <details>
            <summary>Encrypted audit files</summary>
            <label>
              Audit passphrase
              <input
                type="password"
                autoComplete="new-password"
                ref={password}
                maxLength={256}
              />
            </label>
            <label>
              Confirm for export
              <input
                type="password"
                autoComplete="new-password"
                ref={repeatPassword}
                maxLength={256}
              />
            </label>
            <p>
              Use at least 12 characters. To view an existing file, enter its
              passphrase above and select the file below. It stays on this
              device.
            </p>
            <button onClick={() => audit(true)}>Export encrypted audit</button>
            {before && (
              <button onClick={() => audit(true, before)}>
                Export older entries
              </button>
            )}
            <label>
              Open encrypted audit
              <input
                type="file"
                accept=".ufaudit"
                onChange={(e) => {
                  const file = e.currentTarget.files?.[0];
                  e.currentTarget.value = "";
                  if (!file) return;
                  const pass = password.current?.value || "";
                  if (password.current) password.current.value = "";
                  if (repeatPassword.current) repeatPassword.current.value = "";
                  page(undefined);
                  void run(async () => {
                    try {
                      if (file.size > 4000000) throw Error();
                      const imported = await decryptAudit(
                        await file.text(),
                        pass,
                      );
                      if (imported.org !== org) throw Error();
                      if (alive.current && !document.hidden) {
                        page({ ...imported, more: false, localFile: true });
                        say(
                          "Opened local audit file. Use View latest for the live journal.",
                        );
                      }
                    } catch {
                      throw new WalletNotice(
                        "Check your passphrase, team and file.",
                      );
                    }
                  });
                }}
              />
            </label>
          </details>
          {journal?.localFile && (
            <strong>
              Local file · View latest to return to the live journal
            </strong>
          )}
          {journal?.rows.map((r) => (
            <p key={r.seq}>
              #{r.seq} · {new Date(r.created).toLocaleString()} · {r.action} ·{" "}
              {r.actor} {r.subject}
            </p>
          ))}
          {journal?.more && (
            <button onClick={() => audit(false, journal.rows.at(-1)?.seq)}>
              Older entries
            </button>
          )}
        </>
      )}
      <p role="status">{busy ? "Working…" : message}</p>
    </fieldset>
  );
}
