"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useMemo, useState } from "react";
import {
  ArrowLeft,
  ArrowUpRight,
  Ban,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  ExternalLink,
  Eye,
  EyeOff,
  FileCheck,
  History,
  LockKeyhole,
  Pause,
  Play,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Wallet,
  X,
} from "lucide-react";
import { useApp } from "@/lib/app-context";
import { useNow } from "@/lib/use-now";
import {
  DEMO_NOW,
  WALLETS,
  getStreamMetrics,
  getStreamProgress,
  type Stream,
} from "@/lib/data";
import {
  cn,
  formatDate,
  formatDateTime,
  formatDuration,
  formatNumber,
  formatRelative,
  isAddressLike,
  shortAddress,
} from "@/lib/format";
import {
  ConfidentialValue,
  EarningsLines,
  FlowHeaderDecoration,
  ProgressBar,
  StatusBadge,
  StreamFlowViz,
} from "@/components/app/primitives";

type ModalType = "withdraw" | "pause" | "resume" | "cancel" | "transfer" | null;

function CopyButton({ value, label = "Copy" }: { value: string; label?: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <button
      type="button"
      className="copy-inline"
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(value);
          setCopied(true);
          window.setTimeout(() => setCopied(false), 1600);
        } catch {
          setCopied(false);
        }
      }}
      aria-label={label}
    >
      {copied ? <Check size={13} /> : <Copy size={13} />}
    </button>
  );
}

export default function StreamDetailPage() {
  const params = useParams<{ id: string }>();
  const {
    role,
    wallet,
    streams,
    payments,
    privacyMode,
    balanceRevealed,
    setBalanceRevealed,
    withdrawFromStream,
    pauseStream,
    resumeStream,
    cancelStream,
    transferStream,
    notify,
  } = useApp();
  const now = useNow(true, 500);
  const [modal, setModal] = useState<ModalType>(null);
  const [withdrawAmount, setWithdrawAmount] = useState("");
  const [transferAddress, setTransferAddress] = useState("");
  const [actionError, setActionError] = useState("");
  const [receipt, setReceipt] = useState<{
    amount: number;
    txHash: string;
  } | null>(null);
  const [copiedLink, setCopiedLink] = useState(false);

  const stream = streams.find((item) => item.id === params.id);
  const revealed = !privacyMode && balanceRevealed;

  const metrics = useMemo(
    () => (stream ? getStreamMetrics(stream, new Date(now)) : null),
    [now, stream],
  );

  if (!stream || !metrics || ![stream.senderAddress, stream.recipientAddress].some(a => a.toLowerCase() === wallet.address.toLowerCase())) {
    return (
      <div className="stream-not-found">
        <span className="app-empty-icon">
          <LockKeyhole size={22} />
        </span>
        <h1>Stream not found.</h1>
        <p>The stream may not exist on this network or has not been indexed yet.</p>
        <Link href="/app/demo/streams" className="btn btn-primary">
          <ArrowLeft size={16} />
          Back to streams
        </Link>
      </div>
    );
  }

  const isRecipient = stream.recipientAddress.toLowerCase() === wallet.address.toLowerCase();
  const isSender = stream.senderAddress.toLowerCase() === wallet.address.toLowerCase();
  const isParticipant = isRecipient || isSender;
  const isAuditor = role === "auditor";
  const canWithdraw = isRecipient && metrics.withdrawable >= 0.000001;
  const canPause = isSender && stream.pausable && stream.status === "active";
  const canResume = isSender && stream.pausable && stream.status === "paused";
  const canCancel = isSender && stream.cancelable && ["active", "paused", "scheduled"].includes(stream.status);
  const canTransfer = isRecipient && stream.transferable && !["completed", "cancelled"].includes(stream.status);
  const progress = getStreamProgress(stream, new Date(now));
  const counterparty = isRecipient
    ? { name: stream.senderName, address: stream.senderAddress, label: "Sender" }
    : { name: stream.recipientName, address: stream.recipientAddress, label: "Recipient" };
  const linkedPayments = payments.filter((payment) => payment.streamId === stream.id);
  const remainingSeconds = Math.max(0, (new Date(stream.end).getTime() - now) / 1000);
  const refundPreview = Math.max(0, stream.allocation - stream.withdrawn - metrics.withdrawable);
  const recipientEntitlement = Math.max(0, metrics.withdrawable);

  const openModal = (type: ModalType) => {
    setActionError("");
    setWithdrawAmount(type === "withdraw" ? metrics.withdrawable.toFixed(6) : "");
    setTransferAddress("");
    setModal(type);
  };

  const closeModal = () => {
    setModal(null);
    setActionError("");
  };

  const copyStreamLink = async () => {
    try {
      await navigator.clipboard.writeText(`${window.location.origin}/app/demo/streams/${stream.id}`);
      setCopiedLink(true);
      notify({ title: "Stream link copied", tone: "success" });
      window.setTimeout(() => setCopiedLink(false), 1600);
    } catch {
      notify({ title: "Could not copy link", tone: "warning" });
    }
  };

  const executeWithdraw = () => {
    const requested = Number(withdrawAmount);
    if (!Number.isFinite(requested) || requested <= 0) {
      setActionError("Enter an amount greater than zero.");
      return;
    }
    if (requested > metrics.withdrawable + 0.0001) {
      setActionError("Requested amount exceeds confirmed withdrawable entitlement.");
      return;
    }
    const result = withdrawFromStream(stream.id, requested);
    if (!result.ok || !result.txHash) {
      setActionError(result.message);
      return;
    }
    setReceipt({ amount: requested, txHash: result.txHash });
    closeModal();
    notify({ title: "Withdrawal submitted", body: result.message, tone: "success" });
  };

  const executePause = () => {
    const result = pauseStream(stream.id);
    if (!result.ok) {
      setActionError(result.message);
      return;
    }
    closeModal();
    notify({ title: "Stream paused", body: result.message, tone: "warning" });
  };

  const executeResume = () => {
    const result = resumeStream(stream.id);
    if (!result.ok) {
      setActionError(result.message);
      return;
    }
    closeModal();
    notify({ title: "Stream resumed", body: result.message, tone: "success" });
  };

  const executeCancel = () => {
    const result = cancelStream(stream.id);
    if (!result.ok) {
      setActionError(result.message);
      return;
    }
    closeModal();
    notify({ title: "Stream cancelled", body: result.message, tone: "warning" });
  };

  const executeTransfer = () => {
    if (!isAddressLike(transferAddress)) {
      setActionError("Enter a valid 0x wallet address.");
      return;
    }
    const result = transferStream(stream.id, transferAddress);
    if (!result.ok) {
      setActionError(result.message);
      return;
    }
    closeModal();
    notify({ title: "Stream transferred", body: result.message, tone: "success" });
  };

  return (
    <div className="stream-detail-page">
      <div className="detail-breadcrumbs">
        <Link href="/app/demo/streams" className="back-link">
          <ArrowLeft size={15} />
          Streams
        </Link>
        <span>/</span>
        <span className="mono">#{stream.id}</span>
      </div>

      <div className="detail-header">
        <div>
          <div className="detail-title-row">
            <h1>Stream #{stream.id}</h1>
            <StatusBadge status={stream.status} />
            <span className="pill pill-dark">NFT #{stream.nftId}</span>
          </div>
          <p className="page-subtitle">{stream.label ?? "Confidential streaming agreement"}</p>
        </div>
        <div className="detail-header-actions">
          <button type="button" className="btn btn-dark-outline btn-sm" onClick={copyStreamLink}>
            {copiedLink ? <Check size={15} /> : <Copy size={15} />}
            Copy link
          </button>
          <a
            href={`https://testnet.bscscan.com/tx/${stream.txHash}`}
            target="_blank"
            rel="noreferrer"
            className="btn btn-dark-outline btn-sm"
          >
            BscScan
            <ExternalLink size={14} />
          </a>
        </div>
      </div>

      <section className="stream-flow-hero graphite-card">
        <FlowHeaderDecoration />
        <div className="stream-flow-hero-top">
          <div>
            <span className="micro-label">Agreement flow</span>
            <h2>
              {stream.status === "active"
                ? "Money is flowing."
                : stream.status === "paused"
                  ? "Earnings are currently paused."
                  : stream.status === "completed"
                    ? "Fully streamed."
                    : stream.status === "cancelled"
                      ? "Agreement cancelled."
                      : "Scheduled to begin soon."}
            </h2>
          </div>
          <button
            type="button"
            className="btn btn-dark-outline btn-sm"
            onClick={() => setBalanceRevealed(!balanceRevealed)}
          >
            {revealed ? <EyeOff size={15} /> : <Eye size={15} />}
            {revealed ? "Hide financials" : "Reveal financials"}
          </button>
        </div>

        <div className="stream-flow-endpoints">
          <div className="stream-endpoint">
            <span className="endpoint-avatar">S</span>
            <div>
              <span className="micro-label">Sender</span>
              <strong>{stream.senderName}</strong>
              <small className="mono">{shortAddress(stream.senderAddress, 6, 5)}</small>
            </div>
          </div>
          <div className="stream-endpoint-mid">
            <span className="stream-flow-state">
              <i className={cn("dot", stream.status === "active" ? "dot-lime dot-pulse" : "dot-muted")} />
              {stream.status === "active" ? "Accruing continuously" : stream.status === "paused" ? "Accrual stopped" : stream.status === "scheduled" ? "Starts later" : "Settled"}
            </span>
            <StreamFlowViz status={stream.status} progress={progress} compact />
            <span className="mono stream-flow-percent">{Math.round(progress * 100)}% elapsed</span>
          </div>
          <div className="stream-endpoint stream-endpoint-right">
            <div>
              <span className="micro-label">Current recipient</span>
              <strong>{stream.recipientName}</strong>
              <small className="mono">{shortAddress(stream.recipientAddress, 6, 5)}</small>
            </div>
            <span className="endpoint-avatar endpoint-avatar-light">R</span>
          </div>
        </div>

        <div className="stream-flow-stats">
          <div>
            <span className="micro-label">Start</span>
            <strong>{formatDate(stream.start, { month: "short", day: "numeric", year: "numeric", hour: "2-digit", minute: "2-digit" })} UTC</strong>
          </div>
          <div>
            <span className="micro-label">End</span>
            <strong>{formatDate(stream.end, { month: "short", day: "numeric", year: "numeric", hour: "2-digit", minute: "2-digit" })} UTC</strong>
          </div>
          <div>
            <span className="micro-label">Duration</span>
            <strong>{formatDuration(metrics.durationSeconds)}</strong>
          </div>
          <div>
            <span className="micro-label">Remaining</span>
            <strong>{stream.status === "completed" ? "0 sec" : formatDuration(remainingSeconds)}</strong>
          </div>
        </div>
      </section>

      {receipt && (
        <div className="settlement-receipt" role="status">
          <span className="receipt-icon">
            <CheckCircle2 size={19} />
          </span>
          <div>
            <strong>Confidential transfer submitted</strong>
            <p>
              {formatNumber(receipt.amount, 2)} cUSDC was submitted for confidential transfer to{" "}
              <span className="mono">{shortAddress(wallet.address)}</span>.
            </p>
            <span className="mono receipt-hash">{receipt.txHash}</span>
          </div>
          <a
            href={`https://testnet.bscscan.com/tx/${receipt.txHash}`}
            target="_blank"
            rel="noreferrer"
            className="btn btn-dark-outline btn-sm"
          >
            View tx
            <ExternalLink size={13} />
          </a>
          <button type="button" className="app-icon-btn app-icon-btn-dark" onClick={() => setReceipt(null)} aria-label="Dismiss receipt">
            <X size={15} />
          </button>
        </div>
      )}

      <div className="detail-main-grid">
        <div className="detail-main-column">
          <section className="financial-card graphite-card">
            <div className="card-heading-row">
              <div>
                <p className="micro-label">Confidential financials</p>
                <h3>Agreement economics</h3>
              </div>
              <span className="pill pill-lime">
                <LockKeyhole size={12} />
                {revealed ? "Authorized view" : "Masked"}
              </span>
            </div>

            {!isParticipant && role !== "finance" ? (
              <div className="restricted-financial-state">
                <span className="app-empty-icon">
                  <LockKeyhole size={20} />
                </span>
                <div>
                  <strong>Financial information is confidential.</strong>
                  <p>Connect as the sender or current recipient to request authorized decryption.</p>
                </div>
              </div>
            ) : (
              <>
                <div className="financial-main-grid">
                  <div className="financial-main-item">
                    <span className="micro-label">Total allocation</span>
                    <strong><ConfidentialValue value={stream.allocation} revealed={revealed} /></strong>
                  </div>
                  <div className="financial-main-item">
                    <span className="micro-label">Accrued</span>
                    <strong><ConfidentialValue value={metrics.accrued} revealed={revealed} /></strong>
                  </div>
                  <div className="financial-main-item financial-highlight">
                    <span className="micro-label">Withdrawable now</span>
                    <strong><ConfidentialValue value={metrics.withdrawable} revealed={revealed} decimals={6} /></strong>
                  </div>
                  <div className="financial-main-item">
                    <span className="micro-label">Previously withdrawn</span>
                    <strong><ConfidentialValue value={stream.withdrawn} revealed={revealed} /></strong>
                  </div>
                  <div className="financial-main-item">
                    <span className="micro-label">Remaining unearned</span>
                    <strong><ConfidentialValue value={metrics.unearned} revealed={revealed} /></strong>
                  </div>
                  <div className="financial-main-item">
                    <span className="micro-label">Effective rate</span>
                    <strong>
                      {revealed ? `${formatNumber(metrics.ratePerSecond * 86400, 2)} / day` : "••••••••"}
                    </strong>
                  </div>
                </div>

                <div className="financial-mini-flow">
                  <EarningsLines active={stream.status === "active"} />
                </div>

                <div className="financial-permission-note">
                  <ShieldCheck size={15} />
                  <span>
                    Authorized by current {isRecipient ? "recipient" : "sender"} permission. Decrypted
                    values stay in temporary client memory and clear on wallet change.
                  </span>
                </div>
              </>
            )}
          </section>

          <section className="lifecycle-card graphite-card">
            <div className="card-heading-row">
              <div>
                <p className="micro-label">Lifecycle history</p>
                <h3>Confirmed agreements events</h3>
              </div>
              <History size={17} className="card-accent-icon" />
            </div>
            <div className="lifecycle-timeline">
              {[...stream.events].reverse().map((event, index) => (
                <div key={event.id} className="lifecycle-item">
                  <span className={cn("lifecycle-dot", index === 0 && "is-latest")} />
                  <div>
                    <strong>{revealed ? event.label : event.label.split(" · ")[0]}</strong>
                    <span className="mono">
                      {formatDateTime(event.timestamp)} UTC
                    </span>
                  </div>
                  {event.transactionHash && (
                    <a
                      href={`https://testnet.bscscan.com/tx/${event.transactionHash}`}
                      target="_blank"
                      rel="noreferrer"
                      className="lifecycle-tx mono"
                    >
                      {shortAddress(event.transactionHash, 5, 4)}
                      <ArrowUpRight size={12} />
                    </a>
                  )}
                </div>
              ))}
            </div>
          </section>
        </div>

        <aside className="detail-side-column">
          <section className="detail-actions-card">
            <p className="micro-label">Available actions</p>
            <h3>Manage this agreement</h3>

            {isAuditor && (
              <p className="action-role-note">
                <LockKeyhole size={14} />
                Auditor permissions are read-only. You cannot move, pause, cancel or transfer funds.
              </p>
            )}

            {canWithdraw && (
              <button type="button" className="btn btn-primary btn-full" onClick={() => openModal("withdraw")}>
                <Wallet size={16} />
                Withdraw earnings
              </button>
            )}

            {isRecipient && stream.status === "completed" && (
              <div className="action-complete-note">
                <Check size={15} />
                This agreement has finished streaming.
              </div>
            )}

            {canPause && (
              <button type="button" className="btn btn-dark-outline btn-full" onClick={() => openModal("pause")}>
                <Pause size={16} />
                Pause stream
              </button>
            )}
            {canResume && (
              <button type="button" className="btn btn-primary btn-full" onClick={() => openModal("resume")}>
                <Play size={16} />
                Resume stream
              </button>
            )}
            {canTransfer && (
              <button type="button" className="btn btn-dark-outline btn-full" onClick={() => openModal("transfer")}>
                <FileCheck size={16} />
                Transfer stream NFT
              </button>
            )}
            {canCancel && (
              <button type="button" className="btn btn-danger btn-full" onClick={() => openModal("cancel")}>
                <Ban size={16} />
                Cancel stream
              </button>
            )}

            <div className="detail-permission-list">
              <div>
                <span>Cancellation</span>
                <strong>{stream.cancelable ? "Sender can cancel" : "Non-cancelable"}</strong>
              </div>
              <div>
                <span>Pause</span>
                <strong>{stream.pausable ? "Sender can pause" : "Non-pausable"}</strong>
              </div>
              <div>
                <span>Ownership</span>
                <strong>{stream.transferable ? "Transferable via NFT" : "Non-transferable"}</strong>
              </div>
            </div>
          </section>

          <section className="public-metadata-card graphite-card">
            <p className="micro-label">Public metadata</p>
            <h3>What anyone can see</h3>
            <div className="metadata-list">
              <div>
                <span>Sender</span>
                <strong className="mono">{shortAddress(stream.senderAddress, 6, 5)}</strong>
                <CopyButton value={stream.senderAddress} label="Copy sender address" />
              </div>
              <div>
                <span>Current recipient</span>
                <strong className="mono">{shortAddress(stream.recipientAddress, 6, 5)}</strong>
                <CopyButton value={stream.recipientAddress} label="Copy recipient address" />
              </div>
              {stream.originalRecipientAddress && stream.originalRecipientAddress !== stream.recipientAddress && (
                <div>
                  <span>Original recipient</span>
                  <strong className="mono">{shortAddress(stream.originalRecipientAddress, 6, 5)}</strong>
                </div>
              )}
              <div>
                <span>Stream contract</span>
                <strong className="mono">{shortAddress("0xC4B7F1B2D9E8A6C3057F92A14D3E8B6C1F0A7D52", 6, 5)}</strong>
              </div>
              <div>
                <span>Network</span>
                <strong>BNB Smart Chain Testnet</strong>
              </div>
              <div>
                <span>Creation transaction</span>
                <a
                  href={`https://testnet.bscscan.com/tx/${stream.txHash}`}
                  target="_blank"
                  rel="noreferrer"
                  className="mono metadata-link"
                >
                  {shortAddress(stream.txHash, 6, 5)}
                  <ArrowUpRight size={12} />
                </a>
              </div>
            </div>
          </section>

          {linkedPayments.length > 0 && (
            <section className="linked-payments-card graphite-card">
              <p className="micro-label">Linked settlements</p>
              <h3>Payment reconciliation</h3>
              <div className="linked-payment-list">
                {linkedPayments.slice(0, 4).map((payment) => (
                  <div key={payment.id} className="linked-payment-row">
                    <div>
                      <strong className="mono">{shortAddress(payment.txHash, 5, 4)}</strong>
                      <span>{formatDateTime(payment.date)} UTC</span>
                    </div>
                    <div className="linked-payment-right">
                      <ConfidentialValue
                        value={payment.amount ?? 0}
                        revealed={revealed && payment.amount !== null}
                        suffix=""
                      />
                      <StatusBadge status={payment.status} />
                    </div>
                  </div>
                ))}
              </div>
            </section>
          )}
        </aside>
      </div>

      {modal && (
        <div className="modal-backdrop" role="presentation" onClick={closeModal}>
          <div
            className="action-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="action-modal-title"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="action-modal-head">
              <div>
                <p className="micro-label">Stream #{stream.id}</p>
                <h3 id="action-modal-title">
                  {modal === "withdraw" && "Withdraw earned funds"}
                  {modal === "pause" && "Pause this stream?"}
                  {modal === "resume" && "Resume this stream?"}
                  {modal === "cancel" && "Cancel this agreement?"}
                  {modal === "transfer" && "Transfer stream ownership"}
                </h3>
              </div>
              <button type="button" className="modal-close" onClick={closeModal} aria-label="Close dialog">
                <X size={18} />
              </button>
            </div>

            {modal === "withdraw" && (
              <>
                <div className="modal-financial-summary">
                  <div>
                    <span>Withdrawable now</span>
                    <strong>{formatNumber(metrics.withdrawable, 6)} cUSDC</strong>
                  </div>
                  <div>
                    <span>Destination</span>
                    <strong className="mono">{shortAddress(wallet.address, 6, 5)}</strong>
                  </div>
                </div>

                <label className="modal-field">
                  <span>Withdrawal amount</span>
                  <div className="modal-input-row">
                    <input
                      type="number"
                      inputMode="decimal"
                      step="0.000001"
                      min="0"
                      max={metrics.withdrawable}
                      value={withdrawAmount}
                      onChange={(event) => {
                        setWithdrawAmount(event.target.value);
                        setActionError("");
                      }}
                    />
                    <span>cUSDC</span>
                    <button
                      type="button"
                      onClick={() => setWithdrawAmount(metrics.withdrawable.toFixed(6))}
                    >
                      MAX
                    </button>
                  </div>
                </label>

                <div className="percentage-row">
                  {[25, 50, 75, 100].map((percent) => (
                    <button
                      key={percent}
                      type="button"
                      onClick={() => setWithdrawAmount(((metrics.withdrawable * percent) / 100).toFixed(6))}
                    >
                      {percent}%
                    </button>
                  ))}
                </div>

                <div className="modal-explainer">
                  <LockKeyhole size={15} />
                  <p>
                    The withdrawal request and amount are encrypted. The onchain transaction
                    reveals timing and addresses, not the transferred value.
                  </p>
                </div>
                <div className="modal-fee-row">
                  <span>Estimated network fee</span>
                  <strong>~0.00042 tBNB</strong>
                </div>
                <p className="modal-confirm-note">
                  Confirmation reflects the confidential transfer result, not merely transaction success.
                </p>
                <button type="button" className="btn btn-primary btn-full" onClick={executeWithdraw}>
                  Confirm withdrawal
                  <ArrowUpRight size={16} />
                </button>
              </>
            )}

            {modal === "pause" && (
              <>
                <div className="modal-detail-list">
                  <div><span>Future accrual</span><strong>Stops at confirmation</strong></div>
                  <div><span>Earned funds</span><strong>Remain withdrawable</strong></div>
                  <div><span>Escrow</span><strong>Remains funded</strong></div>
                  <div><span>Resume policy</span><strong>End date extends by paused duration</strong></div>
                </div>
                <p className="modal-confirm-note">
                  The recipient can still withdraw funds earned before the pause.
                </p>
                <button type="button" className="btn btn-primary btn-full" onClick={executePause}>
                  <Pause size={16} />
                  Confirm pause
                </button>
              </>
            )}

            {modal === "resume" && (
              <>
                <div className="modal-detail-list">
                  <div><span>Accrual</span><strong>Continues from now</strong></div>
                  <div><span>Paused duration</span><strong>Excluded from active earning time</strong></div>
                  <div><span>Effective end date</span><strong>Extended automatically</strong></div>
                </div>
                <button type="button" className="btn btn-primary btn-full" onClick={executeResume}>
                  <Play size={16} />
                  Confirm resume
                </button>
              </>
            )}

            {modal === "cancel" && (
              <>
                <div className="modal-financial-summary modal-financial-summary-stack">
                  <div>
                    <span>Original allocation</span>
                    <strong>{formatNumber(stream.allocation, 2)} cUSDC</strong>
                  </div>
                  <div>
                    <span>Earned entitlement</span>
                    <strong>{formatNumber(metrics.accrued, 2)} cUSDC</strong>
                  </div>
                  <div>
                    <span>Previously withdrawn</span>
                    <strong>{formatNumber(stream.withdrawn, 2)} cUSDC</strong>
                  </div>
                  <div>
                    <span>Recipient can still claim</span>
                    <strong>{formatNumber(recipientEntitlement, 2)} cUSDC</strong>
                  </div>
                  <div>
                    <span>Sender refund</span>
                    <strong className="lime-text">{formatNumber(refundPreview, 2)} cUSDC</strong>
                  </div>
                </div>
                <div className="modal-explainer modal-explainer-warning">
                  <Clock size={15} />
                  <p>
                    This action is final. Additional accrual stops immediately. The recipient
                    keeps the right to claim unpaid earned funds even after cancellation.
                  </p>
                </div>
                <button type="button" className="btn btn-danger btn-full" onClick={executeCancel}>
                  <Ban size={16} />
                  Cancel stream and settle
                </button>
              </>
            )}

            {modal === "transfer" && (
              <>
                <div className="transfer-warning-box">
                  <FileCheck size={17} />
                  <p>
                    Transferring this stream gives the new owner the right to claim its
                    remaining unpaid earnings. You will lose your withdrawal rights.
                  </p>
                </div>
                <label className="modal-field">
                  <span>New owner wallet address</span>
                  <input
                    type="text"
                    placeholder="0x…"
                    value={transferAddress}
                    onChange={(event) => {
                      setTransferAddress(event.target.value);
                      setActionError("");
                    }}
                  />
                </label>
                <div className="modal-detail-list">
                  <div><span>Stream NFT</span><strong>#{stream.nftId}</strong></div>
                  <div><span>Future withdrawal rights</span><strong>Move to new owner</strong></div>
                  <div><span>Previously decrypted information</span><strong>Cannot be erased</strong></div>
                </div>
                <button type="button" className="btn btn-primary btn-full" onClick={executeTransfer}>
                  <FileCheck size={16} />
                  Confirm ownership transfer
                </button>
              </>
            )}

            {actionError && (
              <p className="modal-error" role="alert">
                {actionError}
              </p>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
