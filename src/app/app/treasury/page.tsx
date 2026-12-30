"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { formatUnits, type Hex } from "viem";
import { UnderflowLogo } from "@/components/brand/UnderflowLogo";
import LiveNav from "@/components/app/LiveNav";
import { address, readRun, settle, type TreasuryRun } from "@/lib/treasury";
import { notice } from "@/lib/wallet";
import "../live.css";
import "../team/team.css";
export default function Treasury() {
  const [key, edit] = useState(""),
    [row, set] = useState<TreasuryRun>(),
    [busy, wait] = useState(false),
    [message, say] = useState(""),
    [value, show] = useState("");
  useEffect(() => {
    edit(new URLSearchParams(location.search).get("key") || "");
  }, []);
  useEffect(() => {
    const hide = () => show("");
    const timer = setTimeout(hide, 30000);
    document.addEventListener("visibilitychange", hide);
    return () => {
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", hide);
    };
  }, [value]);
  async function run(task: () => Promise<void>) {
    wait(true);
    show("");
    say("");
    try {
      await task();
    } catch (e) {
      say(notice(e));
      set(undefined);
    } finally {
      wait(false);
    }
  }
  function act(i: number, read: boolean) {
    if (!row) return;
    void run(async () => {
      const result = await settle(row, i, read);
      if (typeof result === "string")
        say(
          "Submitted · " +
            result +
            " · Check confirmation and reveal totals again.",
        );
      else
        show(
          "Allocation " +
            (i + 1) +
            " · funded " +
            formatUnits(result[0], 6) +
            " · paid or refunded " +
            formatUnits(result[1], 6) +
            " cUSDCMock",
        );
    });
  }
  return (
    <div className="lv">
      <header className="lv-top">
        <Link href="/">
          <UnderflowLogo variant="dark" size="sm" />
        </Link>
        <LiveNav />
      </header>
      <main className="tm">
        <div className="lv-heading">
          <h1>
            Team treasury<span>.</span>
          </h1>
        </div>
        <fieldset className="tm-card govern" disabled={busy}>
          <h2>Claim a payroll allocation</h2>
          <p>
            Experimental ·{" "}
            <a href={"https://testnet.bscscan.com/address/" + address}>
              BSC testnet ↗
            </a>{" "}
            · <Link href="/app/team">Review team requests</Link>
          </p>
          <label>
            Payroll key
            <input
              value={key}
              onChange={(e) => {
                edit(e.target.value);
                set(undefined);
                show("");
                say("");
              }}
            />
          </label>
          <button
            disabled={!/^0x[a-fA-F0-9]{64}$/.test(key)}
            onClick={() => void run(async () => set(await readRun(key as Hex)))}
          >
            Connect and check payroll
          </button>
          {row && (
            <>
              <h3>
                {row.state} ·{" "}
                {Number(!!(row.votes & 1)) + Number(!!(row.votes & 2))}/2 votes
              </h3>
              <p>
                Maker {row.maker} · vote by{" "}
                {new Date(Number(row.end) * 1000).toLocaleString()}
              </p>
              <p>
                Start{" "}
                {row.start
                  ? new Date(Number(row.start) * 1000).toLocaleString()
                  : "on activation"}{" "}
                · {Number(row.duration) / 60} minutes
              </p>
              {row.lines.map(([recipient], i) => (
                <article key={i} className="execution">
                  <p>
                    {i + 1} · {recipient}
                  </p>
                  {(row.account === recipient || row.account === row.maker) && (
                    <button onClick={() => act(i, true)}>Reveal totals</button>
                  )}
                  {row.state === "refundable" && row.account === row.maker && (
                    <button onClick={() => act(i, false)}>Refund</button>
                  )}
                  {row.state === "activated" && row.account === recipient && (
                    <button onClick={() => act(i, false)}>Claim accrued</button>
                  )}
                </article>
              ))}
            </>
          )}
          <p role="status">{busy ? "Checking wallet…" : value || message}</p>
        </fieldset>
      </main>
    </div>
  );
}
