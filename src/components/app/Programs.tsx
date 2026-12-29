"use client";
import { useEffect, useState, useRef } from "react";
import Link from "next/link";
import { formatUnits, type Address } from "viem";
import { Contacts, Queue, type Entry } from "./FundingPlan";
import { useDraft } from "./DraftBox";
import { payroll } from "../../../sdk/index";
import { cliffVesting, stagedGrant, type Stage } from "../../../sdk/schedules";
import { schedule, type Opening, type Program } from "../../../sdk/schedules";
import {
  submit,
  reconcileProgram,
  excluded,
  type Submission,
} from "@/lib/program";
import { notice } from "@/lib/wallet";
const explain = {
  grants:
    "Fund approved awards as fixed linear streams. Each grant unlocks over the selected duration. No pause, cancellation or transfer.",
  recurring:
    "Schedule 2–12 consecutive pay periods. Enter each wallet’s amount per period. Fund future periods up front. Each stream is cancelable, with no pause or transfer.",
  batch:
    "Open fixed one-minute payment streams. Recipients withdraw after accrual. No pause, cancellation or transfer.",
};
export default function Programs({
  account,
  program,
  cliff = false,
  controls,
  lock,
}: {
  account: Address;
  program: Program;
  cliff?: boolean;
  controls: React.ReactNode;
  lock: (value: boolean) => void;
}) {
  const [lines, setLines] = useState<Entry[]>([]),
    [amount, setAmount] = useState(""),
    [recipient, setRecipient] = useState("");
  const [date, setDate] = useState(""),
    [days, setDays] = useState(program === "grants" ? "90" : "14"),
    [periods, setPeriods] = useState("2");
  const [plan, setPlan] = useState<{ openings: Opening[]; total: bigint }>(),
    [done, save] = useState<{ hash: string; id: string }[]>([]);
  const [pending, track] = useState<Submission>(),
    [message, say] = useState(""),
    [visible, show] = useState(false);
  const alive = useRef(true),
    working = useRef(false);
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);
  useEffect(() => {
    if (!lines.length) return;
    const warn = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = true;
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [lines.length]);
  useEffect(() => {
    if (!visible) return;
    const hide = () => show(false);
    const timer = setTimeout(hide, 30000);
    document.addEventListener("visibilitychange", hide);
    return () => {
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", hide);
    };
  }, [visible]);
  const [percent, portion] = useState("25"),
    [milestones, stage] = useState<Stage[]>([]);
  const [uncertain, mark] = useState(0);
  const settings = {
    lines,
    date,
    days,
    periods,
    percent,
    milestones,
    start: date ? Date.parse(date) / 1000 : 0,
  };
  function build(input: typeof settings, now: number) {
    const { lines, date, days, periods, percent, milestones, start } = input;
    if (
      ![date, days, periods, percent].every((x) => typeof x === "string") ||
      !Array.isArray(milestones) ||
      !Array.isArray(lines) ||
      lines.some((l) => typeof l.amount !== "string") ||
      start !== (date ? Date.parse(date) / 1000 : 0)
    )
      throw Error("Invalid schedule or changed time zone.");
    payroll(lines, account, excluded);
    if (cliff) return cliffVesting(lines, start, +days, +percent, now);
    if (milestones.length) {
      if (program !== "grants" || start)
        throw Error("Invalid milestone terms.");
      return stagedGrant(lines, milestones, +days, now);
    }
    return schedule(
      program,
      lines,
      start,
      +days,
      program === "recurring" ? +periods : 1,
      now,
    );
  }
  function snapshot(
    history = done,
    ticket: Submission | null = pending ?? null,
    unknown = uncertain,
  ) {
    return { settings, done: history, pending: ticket, unknown };
  }
  const vault = useDraft(
    account,
    cliff ? "cliff" : program,
    () => {
      if (!plan) throw Error("Review the schedule before saving.");
      return snapshot();
    },
    (data) => {
      const config = data.settings;
      const result = build(config, config.start ? config.start - 1 : 0);
      const { done: history, pending: ticket, unknown } = data;
      if (
        !Array.isArray(history) ||
        history.some(
          (r) =>
            typeof r.hash !== "string" ||
            !/^0x[0-9a-f]{64}$/i.test(r.hash) ||
            typeof r.id !== "string" ||
            !/^\d{1,36}$/.test(r.id),
        ) ||
        new Set(history.map((r) => r.id)).size !== history.length ||
        !Number.isInteger(unknown) ||
        unknown < 0 ||
        unknown > 8 ||
        (ticket &&
          (unknown ||
            !["single", "batch"].includes(ticket.kind) ||
            typeof ticket.ref !== "string" ||
            !ticket.ref ||
            ticket.ref.length > 1024 ||
            !Number.isInteger(ticket.size) ||
            ticket.size < 1 ||
            ticket.size > 8)) ||
        history.length + unknown + (ticket?.size ?? 0) > result.openings.length
      )
        throw Error("Invalid progress record.");
      setLines(config.lines);
      setDate(config.date);
      setDays(config.days);
      setPeriods(config.periods);
      portion(config.percent);
      stage(config.milestones);
      save(history);
      track(ticket ?? undefined);
      mark(unknown);
      show(false);
      setRecipient("");
      setAmount("");
      setPlan(result);
      say("");
    },
  );
  function prepare() {
    try {
      if (amount || recipient)
        throw Error("Add or clear the unfinished recipient.");
      setPlan(build(settings, Math.floor(Date.now() / 1000)));
      say("");
      show(false);
    } catch (e) {
      say((e as Error).message);
    }
  }
  async function recover() {
    const value = prompt(
      "Enter the confirmed transaction hash from the wallet. Leave blank only after checking no payment is pending or successful.",
    );
    if (value === null || !plan) return;
    lock(true);
    try {
      if (value) {
        if (
          !/^0x[0-9a-f]{64}$/i.test(value) ||
          done.some((r) => r.hash.toLowerCase() === value.toLowerCase())
        )
          throw Error();
        const matched = await reconcileProgram(
          account,
          remaining.slice(0, uncertain || pending?.size),
          { kind: "single", ref: value, size: uncertain || pending!.size },
        );
        await vault.checkpoint(snapshot([...done, ...matched], null, 0));
        save([...done, ...matched]);
        say("Terms matched. Check each funded amount.");
      } else {
        if (
          !confirm(
            "Clear this reference only if the payment was never sent or conclusively reverted. Retrying a successful payment pays twice.",
          )
        )
          return;
        await vault.checkpoint(snapshot(done, null, 0));
        say("Reference cleared. Check your wallet before retrying.");
      }
      track(undefined);
      mark(0);
    } catch {
      say(
        "Could not verify or save this receipt. Check the wallet and saved draft.",
      );
    } finally {
      lock(false);
    }
  }
  const remaining = plan?.openings.slice(done.length) ?? [];
  async function run(size: number) {
    if (working.current || uncertain || vault.busy) return;
    const sizeNow = Math.min(size, remaining.length);
    if (
      !pending &&
      milestones.length &&
      (sizeNow !== 1 ||
        !confirm(
          "Confirm completion of " +
            milestones[remaining[0].period - 1].name +
            " for " +
            remaining[0].recipient +
            " before funding this grant.",
        ))
    )
      return;
    working.current = true;
    lock(true);
    show(false);
    try {
      if (!pending) {
        say("Checking wallet and preparing encrypted openings…");
        const result = await submit(
          account,
          remaining.slice(0, size),
          () => alive.current,
          async () => {
            await vault.checkpoint(snapshot(done, null, sizeNow));
            mark(sizeNow);
          },
        );
        track(result);
        mark(0);
        await vault.checkpoint(snapshot(done, result, 0));
        say("Submitted. Check the receipt before continuing.");
      } else {
        say("Checking onchain terms…");
        const results = await reconcileProgram(
          account,
          remaining.slice(0, pending.size),
          pending,
        );
        if (results.some((r) => done.some((d) => d.id === r.id)))
          throw Error("Duplicate receipt");
        await vault.checkpoint(snapshot([...done, ...results], null, 0));
        save([...done, ...results]);
        track(undefined);
        say("Opening terms confirmed. Verify each funded amount.");
      }
    } catch (e) {
      say(notice(e));
    } finally {
      working.current = false;
      lock(false);
    }
  }
  return (
    <>
      <p>
        {cliff
          ? "Locked vesting. Nothing accrues before the cliff. The first tranche unlocks linearly over 60 seconds, then the remainder starts a separate linear stream. Fund both before the cliff."
          : explain[program]}
      </p>
      {vault.box}
      {program==="grants"&&!cliff&&<p><Link href="/app/milestones">Use the separate onchain milestone vault ↗</Link></p>}
      <p>
        Test tokens only. Use externally owned wallets. Review your schedule
        before saving an encrypted draft. Unsaved changes clear when you leave.
        No automatic renewals.
      </p>
      <fieldset disabled={vault.busy}>
        {!plan ? (
          <>
            <Contacts account={account} onPick={setRecipient} />
            <label>
              Recipient
              <input
                value={recipient}
                onChange={(e) => setRecipient(e.target.value.trim())}
              />
            </label>
            <label>
              cUSDCMock {program === "recurring" ? "per period" : "amount"}
              <input
                autoComplete="off"
                type="password"
                inputMode="decimal"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
              />
            </label>
            <Queue
              rows={lines}
              account={account}
              blocked={excluded}
              amount={amount}
              recipient={recipient}
              onChange={(v) => {
                setLines(v);
                setAmount("");
                setRecipient("");
              }}
            />
            {program === "recurring" && (
              <>
                <label>
                  Pay every
                  <select
                    value={days}
                    onChange={(e) => setDays(e.target.value)}
                  >
                    {[7, 14, 30].map((n) => (
                      <option key={n} value={n}>
                        {n} days
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  Periods
                  <input
                    type="number"
                    min="2"
                    max="12"
                    value={periods}
                    onChange={(e) => setPeriods(e.target.value)}
                  />
                </label>
              </>
            )}
            {cliff && (
              <label>
                Cliff percentage
                <input
                  type="number"
                  min="1"
                  max="100"
                  value={percent}
                  onChange={(e) => portion(e.target.value)}
                />
              </label>
            )}
            {program === "grants" && !cliff && (
              <>
                <button
                  className="btn"
                  onClick={() => {
                    setDate("");
                    stage(
                      milestones.length
                        ? []
                        : [
                            { name: "", percent: 50 },
                            { name: "", percent: 50 },
                          ],
                    );
                  }}
                >
                  {milestones.length ? "Use single grant" : "Add milestones"}
                </button>
                {milestones.length > 0 && (
                  <>
                    <p>
                      Fund each milestone manually after confirming delivery. No
                      funds are reserved in advance. Whole percentages must
                      total 100. Rounding goes to the final stage.
                    </p>
                    {milestones.map((m, i) => (
                      <div key={i}>
                        <label>
                          Milestone {i + 1}
                          <input
                            maxLength={60}
                            value={m.name}
                            onChange={(e) =>
                              stage(
                                milestones.map((v, j) =>
                                  i === j ? { ...v, name: e.target.value } : v,
                                ),
                              )
                            }
                          />
                        </label>
                        <label>
                          Share {i + 1} (%)
                          <input
                            type="number"
                            min="1"
                            max="100"
                            value={m.percent}
                            onChange={(e) =>
                              stage(
                                milestones.map((v, j) =>
                                  i === j
                                    ? { ...v, percent: Number(e.target.value) }
                                    : v,
                                ),
                              )
                            }
                          />
                        </label>
                        {milestones.length > 2 && (
                          <button
                            className="btn"
                            onClick={() =>
                              stage(milestones.filter((_, j) => i !== j))
                            }
                          >
                            Remove milestone {i + 1}
                          </button>
                        )}
                      </div>
                    ))}
                    {milestones.length < 12 && (
                      <button
                        className="btn"
                        onClick={() =>
                          stage([...milestones, { name: "", percent: 0 }])
                        }
                      >
                        Add another milestone
                      </button>
                    )}
                  </>
                )}
              </>
            )}
            {program === "grants" && (
              <label>
                {cliff ? "Days after cliff tranche" : "Grant duration in days"}
                <input
                  type="number"
                  min="1"
                  max="3650"
                  value={days}
                  onChange={(e) => setDays(e.target.value)}
                />
              </label>
            )}
            {!milestones.length && (
              <label>
                {cliff ? "Cliff date" : "Local start"} ·{" "}
                {cliff || program === "recurring"
                  ? "required"
                  : "blank for confirmation time"}
                <input
                  type="datetime-local"
                  value={date}
                  onChange={(e) => setDate(e.target.value)}
                />
              </label>
            )}
            <button
              className="btn btn-primary"
              disabled={!lines.length}
              onClick={prepare}
            >
              Review schedule
            </button>
          </>
        ) : (
          <>
            <h3>
              {done.length} of {plan.openings.length} opened
            </h3>
            <button className="btn" onClick={() => show(!visible)}>
              {visible ? "Hide allocations" : "Review allocations"}
            </button>
            {visible && <p>Total · {formatUnits(plan.total, 6)} cUSDCMock</p>}
            {plan.openings.map((r, i) => (
              <div key={i} className="pay-row">
                <strong>
                  {i + 1}.{" "}
                  {cliff
                    ? r.period === 1
                      ? "Cliff · "
                      : "Remainder · "
                    : milestones.length
                      ? milestones[r.period - 1].name + " · "
                      : program === "recurring"
                        ? "Period " + r.period + " · "
                        : ""}
                  {done[i]
                    ? "Opened"
                    : pending && i < done.length + pending.size
                      ? "Submitted"
                      : i === done.length
                        ? "Next"
                        : "Queued"}
                </strong>
                <p>
                  {r.recipient} · {visible ? r.amount : "••••••"}
                </p>
                <p>
                  {r.start
                    ? new Date(r.start * 1000).toLocaleString()
                    : "Confirmation"}{" "}
                  ·{" "}
                  {r.seconds === 60
                    ? "60 seconds"
                    : r.seconds / 86400 + " days"}
                </p>
                {done[i] && (
                  <>
                    <Link href={"/app/streams/" + done[i].id}>
                      Verify funding #{done[i].id} ↗
                    </Link>
                    {" · "}
                    <a
                      href={"https://testnet.bscscan.com/tx/" + done[i].hash}
                      target="_blank"
                      rel="noreferrer"
                    >
                      Receipt ↗
                    </a>
                  </>
                )}
              </div>
            ))}
            <p>
              Authorize for ten minutes. Supported wallets can submit up to
              eight openings atomically. Check every deposit, then revoke the
              operator.
            </p>
            {controls}
            {(!!uncertain || pending) && (
              <button className="btn" onClick={() => void recover()}>
                Resolve interrupted payment
              </button>
            )}
            {uncertain ? (
              <p>
                Check wallet history before continuing. No reference received.
              </p>
            ) : pending ? (
              <>
                <p>Wallet reference · {pending.ref}</p>
                <button className="btn btn-primary" onClick={() => void run(0)}>
                  Check submission
                </button>
              </>
            ) : (
              remaining.length > 0 && (
                <>
                  <button className="btn" onClick={() => void run(1)}>
                    {milestones.length
                      ? "Confirm milestone and fund"
                      : "Open next stream"}
                  </button>
                  {remaining.length > 1 && !milestones.length && (
                    <button
                      className="btn btn-primary"
                      onClick={() => void run(8)}
                    >
                      Batch next {Math.min(remaining.length, 8)}
                    </button>
                  )}
                </>
              )
            )}
            {!uncertain && !pending && !done.length && (
              <button
                className="btn"
                onClick={() => {
                  setPlan(undefined);
                  say("");
                }}
              >
                Edit schedule
              </button>
            )}
            <button
              className="btn"
              onClick={() => {
                if (
                  confirm(
                    "Discard this local plan? Save receipt references and reconcile pending transactions before starting again.",
                  )
                ) {
                  setPlan(undefined);
                  save([]);
                  track(undefined);
                  mark(0);
                  setLines([]);
                  vault.detach();
                  say("");
                }
              }}
            >
              Discard plan
            </button>
          </>
        )}
      </fieldset>
      <p role="status">{message}</p>
    </>
  );
}
