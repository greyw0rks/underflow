"use client";
import { useState, useEffect, useLayoutEffect, useRef } from "react";
import { getAddress, formatUnits, type Address } from "viem";
import Link from "next/link";
import {
  parsePayroll,
  payroll,
  vesting,
  vested,
  type Allocation,
} from "../../../sdk/index";

export type Entry = Allocation & { hash?: string; id?: string };
export function Contacts({
  account,
  onPick,
}: {
  account: Address;
  onPick: (address: string) => void;
}) {
  const [teams, set] = useState<{ id: string; name: string }[]>([]);
  const [org, select] = useState("");
  const [contacts, show] = useState<{ wallet: string; label: string }[]>([]);
  const [status, say] = useState("");
  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      const r = await fetch("/api/team", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          wallet: getAddress(account),
          action: org ? "contacts" : "list",
          org,
        }),
        signal: controller.signal,
      });
      if (!r.ok) throw Error();
      const data = await r.json();
      if (controller.signal.aborted) return;
      if (!org) {
        set(data.orgs);
        say(data.orgs.length ? "" : "Create a team to share contacts.");
      } else {
        show(data.contacts);
        say(data.contacts.length ? "" : "No contacts in this team.");
      }
    }
    void load().catch(() => {
      if (!controller.signal.aborted) say("Sign in to Teams to load contacts.");
    });
    return () => controller.abort();
  }, [account, org]);
  return (
    <details>
      <summary>Use a team contact</summary>
      {teams.length > 0 && (
        <label>
          Team directory
          <select
            value={org}
            onChange={(e) => {
              show([]);
              say("");
              select(e.target.value);
            }}
          >
            <option value="">Choose team</option>
            {teams.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name}
              </option>
            ))}
          </select>
        </label>
      )}
      {contacts.length > 0 && (
        <label>
          Choose contact
          <select value="" onChange={(e) => onPick(e.target.value)}>
            <option value="">Select wallet</option>
            {contacts.map((c) => (
              <option value={c.wallet} key={c.wallet}>
                {c.label} · {c.wallet}
              </option>
            ))}
          </select>
        </label>
      )}
      <p>
        {status} Verify the full address before signing.{" "}
        <Link href="/app/team">Manage contacts ↗</Link>
      </p>
    </details>
  );
}
export function Queue({
  rows,
  account,
  blocked,
  onChange,
  recipient,
  amount,
}: {
  rows: Entry[];
  account: Address;
  blocked: string[];
  onChange: (rows: Entry[]) => void;
  recipient: string;
  amount: string;
}) {
  const [error, say] = useState("");
  const [reveal, toggle] = useState(false);
  useEffect(() => {
    if (!reveal) return;
    const hide = () => toggle(false);
    document.addEventListener("visibilitychange", hide);
    const timer = setTimeout(hide, 30000);
    return () => {
      document.removeEventListener("visibilitychange", hide);
      clearTimeout(timer);
    };
  }, [reveal]);
  function add(next: Allocation[]) {
    try {
      const data = payroll([...rows, ...next], account, blocked);
      onChange(
        data.items.map(({ recipient, amount }) => ({ recipient, amount })),
      );
      say("");
      toggle(false);
    } catch (e) {
      say((e as Error).message);
    }
  }
  const pending = useRef<FileReader | null>(null);
  useLayoutEffect(
    () => () => {
      pending.current?.abort();
    },
    [rows, recipient, amount, account],
  );
  const submitted = rows.some((r) => r.hash);
  return (
    <div className="pay-list">
      {!submitted && (
        <>
          <button
            className="btn"
            type="button"
            onClick={() => add([{ recipient, amount }])}
          >
            Add recipient
          </button>
          <label>
            Or import CSV · recipient,amount
            <input
              type="file"
              accept=".csv,text/csv"
              onChange={(e) => {
                const file = e.currentTarget.files?.[0];
                e.currentTarget.value = "";
                if (!file) return;
                if (file.size > 8192) {
                  say("Maximum file size is 8 KB.");
                  return;
                }
                pending.current?.abort();
                const reader = (pending.current = new FileReader());
                reader.onload = () => {
                  if (!e.target.isConnected || e.target.matches(":disabled"))
                    return;
                  try {
                    add(parsePayroll(String(reader.result)));
                  } catch (e) {
                    say((e as Error).message);
                  }
                };
                reader.onerror = () => say("Could not read file.");
                reader.readAsText(file);
              }}
            />
          </label>
        </>
      )}
      {error && <p role="alert">{error}</p>}
      {rows.length > 0 && (
        <>
          <strong>
            {rows.filter((r) => r.id).length} of {rows.length} opened
          </strong>
          <button type="button" className="btn" onClick={() => toggle(!reveal)}>
            {reveal ? "Hide amounts" : "Review amounts"}
          </button>
          {reveal && (
            <p>
              Total · {formatUnits(payroll(rows, account, blocked).total, 6)}{" "}
              cUSDCMock
            </p>
          )}
          {rows.map((r, i) => (
            <div className="pay-row" key={r.recipient}>
              <strong>
                {i + 1}.{" "}
                {r.id
                  ? "Opened"
                  : r.hash
                    ? "Check receipt"
                    : rows.find((x) => !x.id) === r
                      ? "Next"
                      : "Queued"}
              </strong>
              <p>
                {r.recipient} · {reveal ? r.amount : "••••••"}
              </p>
              {r.hash && (
                <a
                  href={"https://testnet.bscscan.com/tx/" + r.hash}
                  target="_blank"
                  rel="noreferrer"
                >
                  Receipt ↗{" "}
                </a>
              )}
              {r.id && (
                <Link href={"/app/streams/" + r.id}>
                  Verify funding #{r.id} ↗
                </Link>
              )}
              {!submitted && (
                <button
                  type="button"
                  className="btn"
                  onClick={() => {
                    onChange(rows.filter((x) => x !== r));
                    say("");
                  }}
                >
                  Remove
                </button>
              )}
            </div>
          ))}
          <button
            className="btn"
            type="button"
            onClick={() => {
              if (
                confirm(
                  "Clear the local queue and receipt links? Submitted transactions remain onchain.",
                )
              ) {
                onChange([]);
                say("");
                toggle(false);
              }
            }}
          >
            Clear queue
          </button>
        </>
      )}
    </div>
  );
}
export function Timeline({
  start,
  minutes,
}: {
  start: string;
  minutes: string;
}) {
  if (!start)
    return <p>Choose the unlock start. Until then, nothing accrues.</p>;
  try {
    const plan = vesting(Date.parse(start) / 1000, +minutes);
    return (
      <div className="pay-list">
        <strong>Linear unlock · local time</strong>
        {[0, 25, 50, 75, 100].map((n) => {
          const at = plan.start + (plan.duration * n) / 100;
          return (
            <div key={n} className="pay-row">
              {new Date(at * 1000).toLocaleString()} ·{" "}
              {String(vested(100n, plan, at))}%
            </div>
          );
        })}
      </div>
    );
  } catch {
    return <p role="alert">Choose a future start and a valid duration.</p>;
  }
}
