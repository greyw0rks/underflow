"use client";

import Link from "next/link";
import { WALLETS } from "@/lib/data";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  ArrowUpRight,
  CalendarClock,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  Eye,
  FileCheck,
  LockKeyhole,
  Pause,
  Plus,
  QrCode,
  ShieldCheck,
  Timer,
  Wallet,
} from "lucide-react";
import { useApp } from "@/lib/app-context";
import {
  cn,
  formatDate,
  formatDuration,
  formatNumber,
  isAddressLike,
  shortAddress,
  toDateTimeLocal,
} from "@/lib/format";
import { ProgressBar, StreamFlowViz } from "@/components/app/primitives";

const STEPS = [
  { id: 0, label: "Recipient" },
  { id: 1, label: "Amount" },
  { id: 2, label: "Schedule" },
  { id: 3, label: "Permissions" },
  { id: 4, label: "Privacy" },
  { id: 5, label: "Review" },
];

const PRESETS = [
  { id: "10m", label: "10 min", seconds: 600, note: "Demo" },
  { id: "1h", label: "1 hour", seconds: 3600, note: "Short" },
  { id: "1d", label: "1 day", seconds: 86400, note: "Daily" },
  { id: "7d", label: "7 days", seconds: 604800, note: "Weekly" },
  { id: "30d", label: "30 days", seconds: 2592000, note: "Monthly" },
  { id: "90d", label: "90 days", seconds: 7776000, note: "Quarterly" },
] as const;

const TX_STAGES = [
  "Preparing agreement",
  "Encrypting financial information",
  "Requesting wallet authorization",
  "Funding the stream",
  "Confirming on BNB Chain",
  "Activating the stream",
  "Issuing the stream NFT",
];

export default function CreateStreamPage() {
  const { role, wallet, funds, createStream, notify, privacyMode, balanceRevealed } = useApp();
  const [nowSnapshot] = useState(() => new Date());
  const timer = useRef<number>(0);
  useEffect(() => () => window.clearTimeout(timer.current), []);
  const demoRecipient = role === "employee" ? WALLETS.finance : WALLETS.employee;
  const [step, setStep] = useState(0);
  const [recipient, setRecipient] = useState("");
  const [nickname, setNickname] = useState("");
  const [amount, setAmount] = useState("6000");
  const [selectedPreset, setSelectedPreset] = useState<string>("30d");
  const [startMode, setStartMode] = useState<"now" | "scheduled">("now");
  const [startValue, setStartValue] = useState(() => {
    const date = new Date(nowSnapshot);
    date.setMinutes(0, 0, 0);
    return toDateTimeLocal(date);
  });
  const [endValue, setEndValue] = useState(() => {
    const date = new Date(nowSnapshot);
    date.setDate(date.getDate() + 30);
    return toDateTimeLocal(date);
  });
  const [cancelable, setCancelable] = useState(true);
  const [pausable, setPausable] = useState(true);
  const [transferable, setTransferable] = useState(true);
  const [error, setError] = useState("");
  const [phase, setPhase] = useState<"form" | "processing" | "success">("form");
  const [stageIndex, setStageIndex] = useState(0);
  const [createdStream, setCreatedStream] = useState<ReturnType<typeof createStream> | null>(null);

  const numericAmount = Number(amount);
  const startDate = startMode === "now" ? nowSnapshot : new Date(startValue);
  const endDate = new Date(endValue);
  const durationSeconds = Math.max(0, (endDate.getTime() - startDate.getTime()) / 1000);
  const validDuration = Number.isFinite(durationSeconds) && durationSeconds >= 60;
  const validAmount = Number.isFinite(numericAmount) && numericAmount > 0 && numericAmount <= funds.confidential && Number(numericAmount.toFixed(6)) === numericAmount;
  const validRecipient = isAddressLike(recipient) && !/^0x0{40}$/.test(recipient);
  const selfWarning = validRecipient && recipient.toLowerCase() === wallet.address.toLowerCase();
  const contractWarning = /^0x[a-fA-F0-9]{40}$/.test(recipient) && /[a-fA-F]{4}$/.test(recipient) && recipient.toLowerCase().endsWith("0000");
  const perSecond = validAmount && durationSeconds > 0 ? numericAmount / durationSeconds : 0;
  const perHour = perSecond * 3600;
  const perDay = perSecond * 86400;
  const progress = step / (STEPS.length - 1);
  const balanceVisible = !privacyMode && balanceRevealed;

  const applyPreset = (seconds: number, id: string) => {
    setSelectedPreset(id);
    const start = startMode === "now" ? nowSnapshot : new Date(startValue);
    if (!Number.isFinite(start.getTime())) { setError("Choose a valid start first."); return; }
    const end = new Date(start.getTime() + seconds * 1000);
    setEndValue(toDateTimeLocal(end));
  };

  const goNext = () => {
    setError("");
    if (step === 0) {
      if (!validRecipient) {
        setError("Enter a valid 0x wallet address (42 characters).");
        return;
      }
      if (selfWarning) {
        setError("You are about to create a stream to your own connected wallet.");
        return;
      }
    }
    if (step === 1 && !validAmount) {
      setError("Check available funds and enter a positive allocation with up to six decimals.");
      return;
    }
    if (step === 2 && !validDuration) {
      setError("The end date must be at least one minute after the start.");
      return;
    }
    setStep((value) => Math.min(STEPS.length - 1, value + 1));
  };

  const goBack = () => {
    setError("");
    setStep((value) => Math.max(0, value - 1));
  };

  const runCreation = () => {
    if (selfWarning || !validRecipient || !validAmount || !validDuration) {
      setError("Review the agreement details before creating the stream.");
      return;
    }
    setError("");
    setPhase("processing");
    setStageIndex(0);

    let current = 0;
    const advance = () => {
      current += 1;
      if (current < TX_STAGES.length) {
        setStageIndex(current);
        timer.current = window.setTimeout(advance, current === 1 ? 700 : 480);
        return;
      }
      const confirmedStart = startMode === "now" ? Date.now() : startDate.getTime();
      if (startMode === "scheduled" && confirmedStart <= Date.now()) {
        setPhase("form"); setStep(2); setError("Choose a future start time."); return;
      }
      const stream = createStream({
        recipient,
        recipientNickname: nickname || undefined,
        amount: numericAmount,
        start: new Date(confirmedStart).toISOString(),
        end: new Date(confirmedStart + durationSeconds * 1000).toISOString(),
        cancelable,
        pausable,
        transferable,
      });
      setCreatedStream(stream);
      setPhase("success");
      notify({
        title: "Your stream is flowing",
        body: `Stream #${stream.id} created and funded with ${formatNumber(numericAmount, 2)} cUSDC.`,
        tone: "success",
      });
    };
    timer.current = window.setTimeout(advance, 650);
  };

  const resetForm = () => {
    setPhase("form");
    setStep(0);
    setRecipient("");
    setNickname("");
    setAmount("6000");
    setSelectedPreset("30d");
    setCreatedStream(null);
    setStageIndex(0);
  };

  if (phase === "processing") {
    return (
      <div className="create-page create-processing-page">
        <div className="processing-card graphite-card">
          <span className="processing-orbit" aria-hidden="true" />
          <p className="micro-label">Confidential stream creation</p>
          <h1>Putting money in motion.</h1>
          <p>
            Each step below reflects an actual stage in the stream creation flow.
            Keep this window open until BNB Chain confirms.
          </p>
          <div className="processing-stages">
            {TX_STAGES.map((stage, index) => {
              const complete = index < stageIndex;
              const active = index === stageIndex;
              return (
                <div key={stage} className={cn("processing-stage", complete && "is-complete", active && "is-active")}>
                  <span className="processing-stage-mark">
                    {complete ? <Check size={14} /> : active ? <span className="processing-spinner" /> : index + 1}
                  </span>
                  <div>
                    <strong>{stage}</strong>
                    <span>{complete ? "Complete" : active ? "In progress…" : "Pending"}</span>
                  </div>
                </div>
              );
            })}
          </div>
          <div className="processing-footnote">
            <LockKeyhole size={15} />
            Encrypted financial information is computed through Zama FHE. Processing time can
            vary with relayer and network conditions.
          </div>
        </div>
      </div>
    );
  }

  if (phase === "success" && createdStream) {
    return (
      <div className="create-page create-success-page">
        <div className="creation-success-card">
          <div className="creation-success-mark">
            <CheckCircle2 size={30} />
          </div>
          <p className="eyebrow">
            Stream #{createdStream.id} · {createdStream.status === "scheduled" ? "Scheduled" : "Active"}
          </p>
          <h1>Your stream is flowing.</h1>
          <p className="creation-success-copy">
            {formatNumber(createdStream.allocation, 2)} cUSDC is now encrypting over{" "}
            {formatDuration(durationSeconds)} for{" "}
            <span className="mono">{shortAddress(createdStream.recipientAddress)}</span>.
          </p>

          <div className="success-flow-graphic">
            <StreamFlowViz status={createdStream.status} progress={0.04} compact />
          </div>

          <div className="creation-receipt-grid">
            <div>
              <span>Stream ID</span>
              <strong className="mono">#{createdStream.id}</strong>
            </div>
            <div>
              <span>Recipient</span>
              <strong className="mono">{shortAddress(createdStream.recipientAddress, 6, 5)}</strong>
            </div>
            <div>
              <span>Starts</span>
              <strong>{formatDate(createdStream.start)}</strong>
            </div>
            <div>
              <span>Ends</span>
              <strong>{formatDate(createdStream.end)}</strong>
            </div>
            <div>
              <span>Status</span>
              <strong className="lime-text">{createdStream.status === "scheduled" ? "Scheduled" : "Active"}</strong>
            </div>
            <div>
              <span>NFT</span>
              <strong>#{createdStream.nftId}</strong>
            </div>
          </div>

          <div className="creation-success-hash">
            <span className="micro-label">Transaction</span>
            <span className="mono">{createdStream.txHash}</span>
          </div>

          <div className="creation-success-actions">
            <Link href={`/app/demo/streams/${createdStream.id}`} className="btn btn-primary">
              View stream
              <ArrowRight size={16} />
            </Link>
            <a
              href={`https://testnet.bscscan.com/tx/${createdStream.txHash}`}
              target="_blank"
              rel="noreferrer"
              className="btn btn-secondary"
            >
              View transaction
              <ArrowUpRight size={16} />
            </a>
            <button
              type="button"
              className="btn btn-dark-outline"
              onClick={() => {
                void navigator.clipboard.writeText(`${window.location.origin}/app/demo/streams/${createdStream.id}`);
                notify({ title: "Stream link copied", tone: "success" });
              }}
            >
              <Copy size={15} />
              Copy stream link
            </button>
            <button type="button" className="btn btn-dark-outline" onClick={resetForm}>
              <Plus size={15} />
              Create another
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="create-page">
      <div className="detail-breadcrumbs">
        <Link href="/app/demo/streams" className="back-link">
          <ArrowLeft size={15} />
          Streams
        </Link>
        <span>/</span>
        <span>New stream</span>
      </div>

      <div className="page-heading-row">
        <div>
          <p className="micro-label">Create confidential stream</p>
          <h1>Put money in motion.</h1>
          <p className="page-subtitle">
            One fully funded linear agreement with configurable permissions.
          </p>
        </div>
        <div className="create-heading-badge">
          <LockKeyhole size={15} />
          Amounts encrypted before submission
        </div>
      </div>

      <div className="create-progress-mobile">
        <div className="create-progress-top">
          <span>Step {step + 1} of {STEPS.length}</span>
          <strong>{STEPS[step].label}</strong>
        </div>
        <ProgressBar value={progress} />
      </div>

      <div className="create-layout">
        <aside className="create-steps-rail">
          <div className="create-steps-card graphite-card">
            <p className="micro-label">Agreement setup</p>
            <div className="create-step-list">
              {STEPS.map((item) => {
                const done = item.id < step;
                const active = item.id === step;
                return (
                  <button
                    key={item.id}
                    type="button"
                    className={cn("create-step-item", active && "is-active", done && "is-done")}
                    onClick={() => setStep(item.id)}
                  >
                    <span className="create-step-number">
                      {done ? <Check size={13} /> : String(item.id + 1).padStart(2, "0")}
                    </span>
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </div>
            <div className="create-rail-note">
              <ShieldCheck size={15} />
              <p>
                The sender address, recipient address, schedule and permissions are public.
                The allocation and derived rates are encrypted.
              </p>
            </div>
          </div>
        </aside>

        <section className="create-form-panel">
          {step === 0 && (
            <div className="create-step-content">
              <div className="create-step-heading">
                <span className="create-step-kicker">Step 01</span>
                <h2>Who receives this stream?</h2>
                <p>Enter the contributor&apos;s wallet address. It will be visible onchain.</p>
              </div>

              <label className="create-field">
                <span className="create-field-label">Recipient wallet address</span>
                <div className="create-input-with-action">
                  <input
                    type="text"
                    className="create-input create-input-mono"
                    placeholder="0x…"
                    value={recipient}
                    onChange={(event) => {
                      setRecipient(event.target.value.trim());
                      setError("");
                    }}
                  />
                  <div className="create-input-actions">
                    <button type="button" className="input-inline-btn" aria-label="Paste address" onClick={async () => {
                      try {
                        const text = await navigator.clipboard.readText();
                        if (text) setRecipient(text.trim());
                      } catch {
                        notify({ title: "Clipboard unavailable", body: "Paste the address manually.", tone: "warning" });
                      }
                    }}>
                      Paste
                    </button>
                    <span className="input-inline-icon" title="QR scanning is supported on compatible mobile devices">
                      <QrCode size={17} />
                    </span>
                  </div>
                </div>
                <button type="button" className="text-link text-link-dark" onClick={()=>{
                  setRecipient(demoRecipient.address); setNickname(demoRecipient.walletLabel); setError("");
                }}>Use {demoRecipient.walletLabel}’s demo wallet</button>
                {recipient && (
                  <span className={cn("field-validation", validRecipient ? "is-valid" : "is-invalid")}>
                    {validRecipient ? (
                      <>
                        <Check size={13} /> Valid wallet address
                      </>
                    ) : (
                      "Enter a valid 42-character 0x address"
                    )}
                  </span>
                )}
              </label>

              <label className="create-field">
                <span className="create-field-label">
                  Local recipient nickname <small>Optional · stored only in this browser</small>
                </span>
                <input
                  type="text"
                  className="create-input"
                  placeholder="e.g. Maya · Design contributor"
                  value={nickname}
                  maxLength={60}
                  onChange={(event) => setNickname(event.target.value)}
                />
              </label>

              {selfWarning && (
                <div className="inline-warning">
                  <ShieldCheck size={16} />
                  Use a different wallet to receive this stream.
                </div>
              )}
              {contractWarning && !selfWarning && (
                <div className="inline-warning">
                  <ShieldCheck size={16} />
                  This address may be a contract. Ensure it can authorize stream withdrawals before funding.
                </div>
              )}

              <div className="create-note-card">
                <Wallet size={18} />
                <div>
                  <strong>Current wallet</strong>
                  <p className="mono">{shortAddress(wallet.address, 8, 6)}</p>
                  <span>This wallet will be recorded as the public sender.</span>
                </div>
              </div>
            </div>
          )}

          {step === 1 && (
            <div className="create-step-content">
              <div className="create-step-heading">
                <span className="create-step-kicker">Step 02</span>
                <h2>Set the financial agreement.</h2>
                <p>This amount is encrypted before it leaves your wallet.</p>
              </div>

              <label className="create-field">
                <span className="create-field-label">Total stream allocation</span>
                <div className="allocation-input-shell">
                  <input
                    type="number"
                    inputMode="decimal"
                    min="0"
                    step="0.01"
                    value={amount}
                    onChange={(event) => {
                      setAmount(event.target.value);
                      setError("");
                    }}
                    placeholder="0.00"
                  />
                  <span className="allocation-token">
                    <i className="dot dot-lime" />
                    cUSDC
                  </span>
                </div>
              </label>

              <div className="create-balance-private">
                <div>
                  <span className="micro-label">Available confidential balance</span>
                  <strong>
                    {balanceVisible ? `${formatNumber(funds.confidential, 2)} cUSDC` : "•••••••• cUSDC"}
                  </strong>
                </div>
                <button type="button" className="text-link text-link-dark" onClick={() => setAmount(String(funds.confidential))}>
                  Use maximum
                </button>
              </div>

              <div className="rate-preview-grid">
                <div>
                  <span>Per second</span>
                  <strong>{formatNumber(perSecond, 6)}</strong>
                </div>
                <div>
                  <span>Per hour</span>
                  <strong>{formatNumber(perHour, 4)}</strong>
                </div>
                <div>
                  <span>Per day</span>
                  <strong>{formatNumber(perDay, 2)}</strong>
                </div>
                <div>
                  <span>Over schedule</span>
                  <strong>{formatDuration(durationSeconds)}</strong>
                </div>
              </div>

              <div className="create-note-card">
                <LockKeyhole size={18} />
                <div>
                  <strong>Integer token accounting</strong>
                  <p>
                    Settlement uses integer token units and confirmed block timestamps. The
                    displayed rates are local estimates shown only to you.
                  </p>
                </div>
              </div>
            </div>
          )}

          {step === 2 && (
            <div className="create-step-content">
              <div className="create-step-heading">
                <span className="create-step-kicker">Step 03</span>
                <h2>Choose the schedule.</h2>
                <p>Start dates and end dates are public stream metadata.</p>
              </div>

              <div className="start-mode-toggle">
                <button
                  type="button"
                  className={cn(startMode === "now" && "is-active")}
                  onClick={() => {
                    setStartMode("now");
                    const start = nowSnapshot;
                    const end = new Date(start.getTime() + (PRESETS.find((item) => item.id === selectedPreset)?.seconds ?? 2592000) * 1000);
                    setEndValue(toDateTimeLocal(end));
                  }}
                >
                  <Clock size={16} />
                  Start immediately
                </button>
                <button
                  type="button"
                  className={cn(startMode === "scheduled" && "is-active")}
                  onClick={() => setStartMode("scheduled")}
                >
                  <CalendarClock size={16} />
                  Schedule future start
                </button>
              </div>

              <div className="preset-grid">
                {PRESETS.map((preset) => (
                  <button
                    key={preset.id}
                    type="button"
                    className={cn("preset-button", selectedPreset === preset.id && "is-active")}
                    onClick={() => applyPreset(preset.seconds, preset.id)}
                  >
                    <strong>{preset.label}</strong>
                    <span>{preset.note}</span>
                  </button>
                ))}
              </div>

              <div className="create-date-grid">
                <label className="create-field">
                  <span className="create-field-label">Starts · local time</span>
                  <input
                    type="datetime-local"
                    className="create-input"
                    value={startMode === "now" ? toDateTimeLocal(nowSnapshot) : startValue}
                    disabled={startMode === "now"}
                    onChange={(event) => {
                      setStartValue(event.target.value);
                      setSelectedPreset("custom");
                    }}
                  />
                  <small className="timezone-note">
                    UTC equivalent: {Number.isFinite(startDate.getTime()) && startDate.toISOString().slice(0, 16).replace("T", " ")} UTC
                  </small>
                </label>
                <label className="create-field">
                  <span className="create-field-label">Ends</span>
                  <input
                    type="datetime-local"
                    className="create-input"
                    value={endValue}
                    onChange={(event) => {
                      setEndValue(event.target.value);
                      setSelectedPreset("custom");
                    }}
                  />
                  <small className="timezone-note">
                    UTC equivalent: {Number.isFinite(endDate.getTime()) && endDate.toISOString().slice(0, 16).replace("T", " ")} UTC
                  </small>
                </label>
              </div>

              <div className="create-note-card">
                <Timer size={18} />
                <div>
                  <strong>Schedule preview · {validDuration ? formatDuration(durationSeconds) : "Choose a valid date range"}</strong>
                  <p>
                    {validDuration && formatDate(startDate, { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" })}
                    {" → "}
                    {validDuration && formatDate(endDate, { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" })} UTC
                  </p>
                </div>
              </div>
            </div>
          )}

          {step === 3 && (
            <div className="create-step-content">
              <div className="create-step-heading">
                <span className="create-step-kicker">Step 04</span>
                <h2>Define the stream permissions.</h2>
                <p>These settings are immutable once the stream is created.</p>
              </div>

              <div className="permission-options">
                <button
                  type="button"
                  className={cn("permission-option", cancelable && "is-active")}
                  onClick={() => setCancelable(true)}
                >
                  <span className="permission-option-icon"><ShieldCheck size={18} /></span>
                  <div>
                    <strong>Cancelable</strong>
                    <p>Sender can stop future accrual. Earned entitlement remains claimable by the recipient.</p>
                  </div>
                  <span className="permission-check">{cancelable && <Check size={14} />}</span>
                </button>
                <button
                  type="button"
                  className={cn("permission-option", !cancelable && "is-active")}
                  onClick={() => setCancelable(false)}
                >
                  <span className="permission-option-icon"><LockKeyhole size={18} /></span>
                  <div>
                    <strong>Non-cancelable</strong>
                    <p>The sender cannot terminate the stream before the scheduled end date.</p>
                  </div>
                  <span className="permission-check">{!cancelable && <Check size={14} />}</span>
                </button>

                <button
                  type="button"
                  className={cn("permission-option", pausable && "is-active")}
                  onClick={() => setPausable(true)}
                >
                  <span className="permission-option-icon"><Pause size={18} /></span>
                  <div>
                    <strong>Pausable</strong>
                    <p>The sender can pause accrual. Paused time extends the effective end date.</p>
                  </div>
                  <span className="permission-check">{pausable && <Check size={14} />}</span>
                </button>
                <button
                  type="button"
                  className={cn("permission-option", !pausable && "is-active")}
                  onClick={() => setPausable(false)}
                >
                  <span className="permission-option-icon"><LockKeyhole size={18} /></span>
                  <div>
                    <strong>Non-pausable</strong>
                    <p>Accrual continues until completion or an eligible cancellation.</p>
                  </div>
                  <span className="permission-check">{!pausable && <Check size={14} />}</span>
                </button>

                <button
                  type="button"
                  className={cn("permission-option", transferable && "is-active")}
                  onClick={() => setTransferable(true)}
                >
                  <span className="permission-option-icon"><FileCheck size={18} /></span>
                  <div>
                    <strong>Transferable via ERC-721</strong>
                    <p>The recipient can transfer remaining entitlement through the stream NFT.</p>
                  </div>
                  <span className="permission-check">{transferable && <Check size={14} />}</span>
                </button>
                <button
                  type="button"
                  className={cn("permission-option", !transferable && "is-active")}
                  onClick={() => setTransferable(false)}
                >
                  <span className="permission-option-icon"><LockKeyhole size={18} /></span>
                  <div>
                    <strong>Non-transferable</strong>
                    <p>Only the assigned recipient can withdraw. Ownership cannot move to another wallet.</p>
                  </div>
                  <span className="permission-check">{!transferable && <Check size={14} />}</span>
                </button>
              </div>
            </div>
          )}

          {step === 4 && (
            <div className="create-step-content">
              <div className="create-step-heading">
                <span className="create-step-kicker">Step 05</span>
                <h2>Know exactly what stays private.</h2>
                <p>Confidentiality protects the numbers. It does not hide the existence of the agreement.</p>
              </div>

              <div className="privacy-matrix-card">
                <div className="privacy-matrix-head">
                  <span>Information</span>
                  <span>Visibility</span>
                </div>
                {[
                  ["Total allocation", "Encrypted", true],
                  ["Payment rate derived from allocation", "Confidential", true],
                  ["Withdrawal amount", "Encrypted", true],
                  ["Earned amount", "Confidential", true],
                  ["Sender address", "Public", false],
                  ["Recipient address", "Public", false],
                  ["Start and end timestamps", "Public", false],
                  ["Stream status", "Public", false],
                  ["NFT ownership", "Public", false],
                  ["Transaction timestamps", "Public", false],
                ].map(([label, visibility, confidential]) => (
                  <div key={String(label)} className="privacy-matrix-row">
                    <span>{label}</span>
                    <span className={cn(confidential ? "visibility-private" : "visibility-public")}>
                      {confidential ? <LockKeyhole size={12} /> : <Eye size={12} />}
                      {visibility}
                    </span>
                  </div>
                ))}
              </div>

              <div className="create-note-card">
                <ShieldCheck size={18} />
                <div>
                  <strong>Who can decrypt this agreement?</strong>
                  <p>
                    You, the recipient, and a finance operator with an authorized protocol
                    delegation. Auditors receive only records explicitly included in a scoped
                    UNDERFLOW grant.
                  </p>
                </div>
              </div>
            </div>
          )}

          {step === 5 && (
            <div className="create-step-content">
              <div className="create-step-heading">
                <span className="create-step-kicker">Step 06</span>
                <h2>Review the agreement.</h2>
                <p>Once funded, the financial terms are encrypted and permissions are immutable.</p>
              </div>

              <div className="review-summary-card">
                <div className="review-summary-group">
                  <span className="micro-label">Agreement</span>
                  <div><span>Recipient</span><strong className="mono">{shortAddress(recipient, 6, 5)}</strong></div>
                  <div><span>Nickname</span><strong>{nickname || "None"}</strong></div>
                  <div><span>Token</span><strong>cUSDC · 6 decimals</strong></div>
                  <div><span>Allocation</span><strong>{formatNumber(numericAmount, 2)} cUSDC</strong></div>
                </div>
                <div className="review-summary-group">
                  <span className="micro-label">Schedule</span>
                  <div><span>Starts</span><strong>{formatDate(startDate, { month: "short", day: "numeric", year: "numeric", hour: "2-digit", minute: "2-digit" })} UTC</strong></div>
                  <div><span>Ends</span><strong>{formatDate(endDate, { month: "short", day: "numeric", year: "numeric", hour: "2-digit", minute: "2-digit" })} UTC</strong></div>
                  <div><span>Duration</span><strong>{formatDuration(durationSeconds)}</strong></div>
                </div>
                <div className="review-summary-group">
                  <span className="micro-label">Permissions</span>
                  <div><span>Cancellation</span><strong>{cancelable ? "Sender can cancel" : "Non-cancelable"}</strong></div>
                  <div><span>Pause</span><strong>{pausable ? "Sender can pause" : "Non-pausable"}</strong></div>
                  <div><span>Ownership</span><strong>{transferable ? "Transferable via NFT" : "Non-transferable"}</strong></div>
                  <div><span>Estimated network fee</span><strong>~0.00058 tBNB</strong></div>
                </div>
              </div>

              <div className="review-encryption-note">
                <LockKeyhole size={17} />
                <p>
                  On confirmation, the allocation will be encrypted client-side and funded
                  into the stream contract. The interface will only display masked values
                  until an authorized decryption succeeds.
                </p>
              </div>
            </div>
          )}

          {error && (
            <p className="create-error" role="alert">
              {error}
            </p>
          )}

          <div className="create-nav-row">
            <button
              type="button"
              className="btn btn-dark-outline"
              onClick={goBack}
              disabled={step === 0}
            >
              <ArrowLeft size={16} />
              Back
            </button>
            {step < STEPS.length - 1 ? (
              <button type="button" className="btn btn-primary" onClick={goNext}>
                Continue
                <ArrowRight size={16} />
              </button>
            ) : (
              <button type="button" className="btn btn-primary" onClick={runCreation}>
                <LockKeyhole size={15} />
                Encrypt and create stream
              </button>
            )}
          </div>
        </section>

        <aside className="create-preview-column">
          <div className="create-preview-card graphite-card">
            <p className="micro-label">Live agreement preview</p>
            <h3>Confidential stream</h3>
            <div className="create-preview-amount">
              <span>Total allocation</span>
              <strong>{validAmount ? `${formatNumber(numericAmount, 2)} cUSDC` : "—"}</strong>
            </div>
            <div className="create-preview-flow">
              <StreamFlowViz status={startMode === "scheduled" ? "scheduled" : "active"} progress={0.06} compact />
            </div>
            <div className="create-preview-pair">
              <div>
                <span className="micro-label">Sender</span>
                <strong>{shortAddress(wallet.address)}</strong>
              </div>
              <div>
                <span className="micro-label">Recipient</span>
                <strong>{validRecipient ? shortAddress(recipient) : "Pending"}</strong>
              </div>
            </div>
            <div className="create-preview-rows">
              <div><span>Duration</span><strong>{validDuration ? formatDuration(durationSeconds) : "—"}</strong></div>
              <div><span>Daily rate</span><strong>{validDuration && validAmount ? `${formatNumber(perDay, 2)} cUSDC` : "—"}</strong></div>
              <div><span>Permissions</span><strong>{[cancelable ? "Cancelable" : "Locked", pausable ? "Pausable" : "Flow-only", transferable ? "Transferable" : "Bound"].join(" · ")}</strong></div>
            </div>
            <p className="fine-print">
              Preview updates locally. No transaction is created until final confirmation.
            </p>
          </div>
        </aside>
      </div>
    </div>
  );
}
