"use client";
import { useEffect, useRef, useState } from "react";
import { formatUnits, type Address } from "viem";
import { teamPlan, type Draft } from "@/lib/teamPlan";
import {
  submit,
  teamOperator,
  reconcileProgram,
  type Submission,
} from "@/lib/program";
import { notice } from "@/lib/wallet";

type Row = {
  id: string;
  maker: string;
  votes: number;
  voted: boolean;
  expires: string;
  fingerprint: string;
};
type Board = {
  policy?: {
    quorum: number;
    daily: string;
    per_plan: string;
    revision: number;
  };
  spent?: string;
  rows: Row[];
};
type Journal = {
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
  const [draft, edit] = useState(initial),
    [date, when] = useState("");
  const [review, show] = useState<{
      row: Row;
      plan: ReturnType<typeof teamPlan>;
    }>(),
    [journal, page] = useState<Journal>();
  const [pending, track] = useState<{
      ticket: Submission;
      plan: ReturnType<typeof teamPlan>;
    }>(),
    [receipt, save] = useState("");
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
      const data = await call<Journal>(download ? "exportAudit" : "audit", {
        before: cursor,
      });
      if (!alive.current || document.hidden) return;
      if (!download) {
        page(data);
        return;
      }
      const a = document.createElement("a");
      const url = URL.createObjectURL(
        new Blob([JSON.stringify({ org, rows: data.rows }, null, 2)], {
          type: "application/json",
        }),
      );
      a.href = url;
      a.download =
        "underflow-audit-" + org + "-" + (cursor || "latest") + ".json";
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 10000);
      older(data.more ? data.rows.at(-1)?.seq : undefined);
      say(
        data.rows.length + " audit entries exported. Store the file privately.",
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
                <button>Save policy</button>
              </form>
            </details>
          )}
          {policy && (
            <>
              <details>
                <summary>New payment request</summary>
                <p>
                  One opening per recipient per period, up to eight. Multiple
                  openings require an atomic wallet. One recipient works with a
                  standard wallet.
                </p>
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
                    <option value="recurring">
                      Recurring payroll · cancelable
                    </option>
                  </select>
                </label>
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
                  {draft.program === "recurring" ? "required" : "optional"}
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
                            " cUSDCMock with team reviewers?",
                        )
                      )
                        return;
                      await call("propose", {
                        draft: plan.draft,
                        revision: policy.revision,
                      });
                      edit(initial);
                      when("");
                      say("Requested approval.");
                      await refresh();
                    })
                  }
                >
                  Request approval
                </button>
              </details>
              <h3>Open requests · {board.rows.length}</h3>
              {board.rows.map((row) => (
                <div key={row.id} className="tm-row">
                  <div>
                    <strong>
                      {row.maker === account ? "Your request" : row.maker}
                    </strong>
                    <p>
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
                                track({ ticket, plan });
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
            Owner and admin access only. Reads and exports are logged. JSON
            files include wallet identifiers and exclude allocations. Keep
            downloaded files private.
          </p>
          <button onClick={() => audit(false)}>View latest</button>
          <button onClick={() => audit(true)}>Export audit JSON</button>
          {before && (
            <button onClick={() => audit(true, before)}>
              Export older entries
            </button>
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
