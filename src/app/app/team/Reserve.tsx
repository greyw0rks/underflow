"use client";
import { useState } from "react";
import Link from "next/link";
import {
  treasuryKey,
  readRun,
  permission,
  fundRun,
  voteRun,
  type TreasuryRun,
} from "@/lib/treasury";
export function Reserve({
  id,
  maker,
  account,
  signers,
  call,
  run,
}: {
  id: string;
  maker: string;
  account: string;
  signers: string[];
  call: <T>(action: string, fields?: Record<string, unknown>) => Promise<T>;
  run: (task: () => Promise<void>) => Promise<void>;
}) {
  const [state, set] = useState<TreasuryRun>(),
    [hash, save] = useState("");
  const key = treasuryKey(maker, id);
  const review = () =>
    call<Parameters<typeof fundRun>[2]>("reviewReserve", { id });
  const button = (label: string, action: () => Promise<string>) => (
    <button
      onClick={() =>
        void run(async () => {
          const tx = await action();
          save(tx);
          set(undefined);
        })
      }
    >
      {label}
    </button>
  );
  const voted = state && !!(state.votes & (account === state.first ? 1 : 2));
  return (
    <>
      <p>
        Team authorization consumed. Verify the onchain deposit separately.
        Reviewers retain access to funded amounts even after role changes.
      </p>
      <p>Payroll key · {key}</p>
      <Link href={"/app/treasury?key=" + key}>
        Recipient claims and sponsor refunds ↗
      </Link>
      <p>Send recipients the claim link. Never share credentials.</p>
      <button
        onClick={() =>
          void run(async () => {
            set(undefined);
            set(await readRun(key, account));
          })
        }
      >
        Check treasury
      </button>
      {maker === account && (
        <>
          {!state && (
            <>
              {button("Authorize treasury", () => permission(account, true))}
              {button("Reserve payroll", async () =>
                fundRun(id, account, await review()),
              )}
            </>
          )}
          {button("Revoke treasury", () => permission(account, false))}
        </>
      )}
      {state && (
        <p>
          {state.state} ·{" "}
          {Number(!!(state.votes & 1)) + Number(!!(state.votes & 2))}/2 votes ·
          deadline {new Date(Number(state.end) * 1000).toLocaleString()}
        </p>
      )}
      {state?.state === "voting" &&
        signers.includes(account) &&
        button(voted ? "Withdraw vote" : "Verify deposits and vote", async () =>
          voteRun(id, account, await review(), !voted),
        )}
      {hash && (
        <p>
          <a href={"https://testnet.bscscan.com/tx/" + hash}>
            Check submitted transaction ↗
          </a>{" "}
          · Refresh after confirmation.
        </p>
      )}
    </>
  );
}
