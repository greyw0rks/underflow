"use client";

import { useState } from "react";
import {
  ArrowDownUp,
  ArrowUpRight,
  Check,
  Copy,
  Eye,
  EyeOff,
  Info,
  LockKeyhole,
  RefreshCw,
  ShieldCheck,
  Wallet,
} from "lucide-react";
import { useApp } from "@/lib/app-context";
import { CONTRACTS } from "@/lib/data";
import { cn, formatNumber, shortAddress } from "@/lib/format";

export default function AssetsPage() {
  const {
    privacyMode,
    balanceRevealed, funds, convert,
    setBalanceRevealed,
    notify,
  } = useApp();
  const [mode, setMode] = useState<"wrap" | "unwrap">("wrap");
  const [amount, setAmount] = useState("2500");
  const [confirmed, setConfirmed] = useState(false);
  const [copied, setCopied] = useState(false);
  const revealed = !privacyMode && balanceRevealed;
  const numeric = Number(amount);

  const submitConversion = () => {
    if (!Number.isFinite(numeric) || numeric <= 0 || !convert(mode === "wrap" ? numeric : -numeric)) {
      notify({ title: "Check your balance and enter a positive amount with up to six decimals", tone: "warning" });
      return;
    }
    setConfirmed(true);
    notify({
      title: mode === "wrap" ? "Wrapping submitted" : "Unwrapping submitted",
      body: `${formatNumber(numeric, 2)} ${mode === "wrap" ? "USDC → cUSDC" : "cUSDC → USDC"} converted in your demo wallet.`,
      tone: "success",
    });
    window.setTimeout(() => setConfirmed(false), 5000);
  };

  return (
    <div className="assets-page">
      <div className="page-heading-row">
        <div>
          <p className="micro-label">Confidential token management</p>
          <h1>Your private balances.</h1>
          <p className="page-subtitle">
            Hold and convert supported test assets without exposing balances publicly.
          </p>
        </div>
        <a
          href="/testnet"
          target="_blank"
          rel="noreferrer"
          className="btn btn-dark-outline btn-sm"
        >
          Open BSC testnet workspace
          <ArrowUpRight size={14} />
        </a>
      </div>

      <div className="assets-grid">
        <section className="asset-balance-card graphite-card">
          <div className="asset-balance-top">
            <div>
              <span className="micro-label">Available balance · confidential</span>
              <p className="asset-balance-number">
                {revealed ? formatNumber(funds.confidential, 2) : "••••••••"}
                <small>cUSDC</small>
              </p>
            </div>
            <button
              type="button"
              className="app-icon-btn app-icon-btn-dark"
              onClick={() => setBalanceRevealed(!balanceRevealed)}
              aria-label={balanceRevealed ? "Hide confidential balance" : "Reveal confidential balance"}
            >
              {balanceRevealed ? <EyeOff size={17} /> : <Eye size={17} />}
            </button>
          </div>
          <div className="asset-balance-meta">
            <span>
              <ShieldCheck size={14} />
              Demo wallet · {revealed ? "visible" : "masked"}
            </span>
            <button
              type="button"
              className="text-link text-link-lime"
              onClick={() => notify({ title: "Demo balance is up to date", tone: "success" })}
            >
              <RefreshCw size={13} />
              Refresh
            </button>
          </div>

          <div className="asset-list">
            <div className="asset-row">
              <div className="asset-token">
                <span className="asset-token-mark asset-token-cusdc">c</span>
                <div>
                  <strong>Confidential USD Coin</strong>
                  <span className="mono">cUSDC · 6 decimals</span>
                </div>
              </div>
              <div className="asset-row-balance">
                <strong>{revealed ? formatNumber(funds.confidential, 2) : "••••••••"}</strong>
                <span>BSC Testnet</span>
              </div>
            </div>
            <div className="asset-row">
              <div className="asset-token">
                <span className="asset-token-mark asset-token-usdc">$</span>
                <div>
                  <strong>USD Coin</strong>
                  <span className="mono">USDC · 6 decimals</span>
                </div>
              </div>
              <div className="asset-row-balance">
                <strong>{revealed ? formatNumber(funds.standard, 2) : "••••••••"}</strong>
                <span>Standard token</span>
              </div>
            </div>
            <div className="asset-row">
              <div className="asset-token">
                <span className="asset-token-mark asset-token-bnb">B</span>
                <div>
                  <strong>Test BNB</strong>
                  <span className="mono">tBNB · 18 decimals</span>
                </div>
              </div>
              <div className="asset-row-balance">
                <strong>0.1842</strong>
                <span>Gas balance</span>
              </div>
            </div>
          </div>

          <div className="asset-contract-details">
            <div>
              <span>cUSDC contract</span>
              <strong className="mono">{shortAddress(CONTRACTS.cusdc, 8, 6)}</strong>
              <button
                type="button"
                className="copy-inline"
                onClick={async () => {
                  await navigator.clipboard.writeText(CONTRACTS.cusdc);
                  setCopied(true);
                  window.setTimeout(() => setCopied(false), 1500);
                }}
                aria-label="Copy cUSDC contract address"
              >
                {copied ? <Check size={13} /> : <Copy size={13} />}
              </button>
            </div>
            <div>
              <span>Network</span>
              <strong>BNB Smart Chain Testnet · Chain 97</strong>
            </div>
          </div>
        </section>

        <section className="wrap-panel graphite-card">
          <div className="wrap-panel-head">
            <div>
              <span className="micro-label">Token conversion</span>
              <h2>Wrap or unwrap test assets</h2>
            </div>
            <span className="wrap-icon"><ArrowDownUp size={18} /></span>
          </div>

          <div className="wrap-mode-toggle">
            <button
              type="button"
              className={cn(mode === "wrap" && "is-active")}
              onClick={() => setMode("wrap")}
            >
              Wrap USDC → cUSDC
            </button>
            <button
              type="button"
              className={cn(mode === "unwrap" && "is-active")}
              onClick={() => setMode("unwrap")}
            >
              Unwrap cUSDC → USDC
            </button>
          </div>

          <label className="create-field">
            <span className="create-field-label">Amount to {mode}</span>
            <div className="allocation-input-shell">
              <input
                type="number"
                inputMode="decimal"
                min="0"
                step="0.01"
                value={amount}
                onChange={(event) => setAmount(event.target.value)}
              />
              <span className="allocation-token">{mode === "wrap" ? "USDC" : "cUSDC"}</span>
            </div>
          </label>

          <div className="wrap-summary">
            <div><span>You receive</span><strong>{Number.isFinite(numeric) ? formatNumber(numeric, 2) : "0.00"} {mode === "wrap" ? "cUSDC" : "USDC"}</strong></div>
            <div><span>Confidential balance after</span><strong>{revealed && Number.isFinite(numeric) ? formatNumber(funds.confidential + (confirmed ? 0 : mode === "wrap" ? numeric : -numeric), 2) : "••••••••"} cUSDC</strong></div>
            <div><span>Estimated fee</span><strong>~0.00036 tBNB</strong></div>
          </div>

          <div className="operator-note">
            <LockKeyhole size={16} />
            <div>
              <strong>Token operator authorization</strong>
              <p>
                The confidential token contract requires operator approval before it can
                move your wrapped balance. You are authorizing only the conversion amount.
              </p>
            </div>
          </div>

          <button type="button" className="btn btn-primary btn-full" onClick={submitConversion} disabled={confirmed}>
            {confirmed ? (
              <>
                <Check size={16} />
                Conversion complete
              </>
            ) : (
              <>
                <Wallet size={16} />
                Authorize and {mode}
              </>
            )}
          </button>

          <p className="fine-print">
            Wrapping and unwrapping may reveal standard-token amounts outside the confidential
            token system. Transaction confirmation does not guarantee an immediate confidential
            balance update.
          </p>
        </section>
      </div>

      <div className="asset-info-strip">
        <Info size={15} />
        <span>
          Demo balances persist in browser storage. Switching accounts or ending
          the session masks the balance.
        </span>
      </div>
    </div>
  );
}
