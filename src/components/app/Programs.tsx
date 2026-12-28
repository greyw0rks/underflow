"use client";
import { useEffect, useState, useRef } from "react";
import Link from "next/link";
import { formatUnits, type Address } from "viem";
import { Contacts, Queue, type Entry } from "./FundingPlan";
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
  controls,
  lock,
}: {
  account: Address;
  program: Program;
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
  function prepare() {
    try {
      if (amount || recipient)
        throw Error("Add or clear the unfinished recipient.");
      setPlan(
        schedule(
          program,
          lines,
          date ? Date.parse(date) / 1000 : 0,
          +days,
          program === "recurring" ? +periods : 1,
          Math.floor(Date.now() / 1000),
        ),
      );
      say("");
      show(false);
    } catch (e) {
      say((e as Error).message);
    }
  }
  const remaining = plan?.openings.slice(done.length) ?? [];
  async function run(size: number) {
    if (working.current) return;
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
        );
        track(result);
        say("Submitted. Check the receipt before continuing.");
      } else {
        say("Checking onchain terms…");
        const results = await reconcileProgram(
          account,
          remaining.slice(0, pending.size),
          pending,
        );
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
      <p>{explain[program]}</p>
      <p>
        Test tokens only. Use externally owned wallets. Drafts and receipt links
        clear when you leave. No automatic renewals.
      </p>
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
                <select value={days} onChange={(e) => setDays(e.target.value)}>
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
          {program === "grants" && (
            <label>
              Grant duration in days
              <input
                type="number"
                min="1"
                max="3650"
                value={days}
                onChange={(e) => setDays(e.target.value)}
              />
            </label>
          )}
          <label>
            Local start ·{" "}
            {program === "recurring"
              ? "required"
              : "blank for confirmation time"}
            <input
              type="datetime-local"
              value={date}
              onChange={(e) => setDate(e.target.value)}
            />
          </label>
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
                {program === "recurring" ? "Period " + r.period + " · " : ""}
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
                {r.seconds === 60 ? "60 seconds" : r.seconds / 86400 + " days"}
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
            Authorize for ten minutes. Supported wallets can submit up to eight
            openings atomically. Check every deposit, then revoke the operator.
          </p>
          {controls}
          {pending ? (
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
                  Open next stream
                </button>
                {remaining.length > 1 && (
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
          {!pending && !done.length && (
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
                setLines([]);
                say("");
              }
            }}
          >
            Discard plan
          </button>
        </>
      )}
      <p role="status">{message}</p>
    </>
  );
}
