"use client";
import { Wallet, ArrowLeftRight } from "lucide-react";
import { WalletChoice } from "./LiveNav";

export function PaymentGate({
  checking,
  wrong,
  busy,
  connect,
}: {
  checking: boolean;
  wrong: boolean;
  busy: boolean;
  connect: () => void;
}) {
  return (
    <div className="payment-gate">
      <fieldset disabled inert aria-hidden="true">
        <label>
          Recipient
          <input placeholder="0x…" />
        </label>
        <label>
          cUSDCMock amount
          <input placeholder="0.00" />
        </label>
        <label>
          Start date
          <input placeholder="On confirmation" />
        </label>
      </fieldset>
      <div className="payment-overlay">
        {checking ? <div role="status">Checking wallet…</div> : <div>
          {wrong ? (
            <ArrowLeftRight aria-hidden="true" />
          ) : (
            <Wallet aria-hidden="true" />
          )}
          <h2>{wrong ? "Switch to BSC testnet" : "Connect your wallet"}</h2>
          <p>
            {wrong
              ? "This payment requires chain 97."
              : "Use a BSC testnet wallet to continue."}
          </p>
          {wrong ? (
            <button type="button" disabled={busy} onClick={connect}>
              Switch network
            </button>
          ) : (
            <WalletChoice connected={false} busy={busy}>
              <button type="button" onClick={connect}>
                Connect wallet
              </button>
            </WalletChoice>
          )}
        </div>}
      </div>
    </div>
  );
}
