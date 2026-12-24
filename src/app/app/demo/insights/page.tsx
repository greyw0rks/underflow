"use client";

import { useMemo, useState } from "react";
import {
  Activity,
  ArrowUpRight,
  BadgeCheck,
  Check,
  ChevronRight,
  CircleDollarSign,
  Clock,
  Copy,
  Database,
  ExternalLink,
  FileCheck,
  Filter,
  KeyRound,
  LockKeyhole,
  Plus,
  RefreshCw,
  Search,
  ShieldCheck,
  ShieldOff,
  TriangleAlert,
  Users,
  X,
} from "lucide-react";
import { useApp } from "@/lib/app-context";
import {
  WALLETS,
  type AuditorGrant,
  type PaymentRecord,
} from "@/lib/data";
import {
  cn,
  formatCurrency,
  formatDate,
  formatDateTime,
  formatNumber,
  formatRelative,
  isAddressLike,
  shortAddress,
} from "@/lib/format";
import { StatusBadge } from "@/components/app/primitives";

type InsightTab = "payments" | "permissions" | "access-log";
type PaymentFilter = "all" | "reconciled" | "pending" | "restricted";

function CopyInline({ value, label = "Copy" }: { value: string; label?: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <button
      type="button"
      className="copy-inline copy-inline-dark"
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(value);
          setCopied(true);
          window.setTimeout(() => setCopied(false), 1500);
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

function PrivateAmount({amount}: {amount:number}) {
  const { privacyMode } = useApp();
  return privacyMode ? "••••••" : formatCurrency(amount);
}

export default function InsightsPage() {
  const {
    role,
    setRole,
    wallet,
    payments,
    grants,
    accessLog,
    streams,
    auditorGranted, auditedPaymentIds,
    setAuditorGranted,
    grantAccess,
    revokeGrant,
    notify,
    privacyMode,
  } = useApp();
  const [tab, setTab] = useState<InsightTab>("payments");
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<PaymentFilter>("all");
  const [selectedPayment, setSelectedPayment] = useState<PaymentRecord | null>(null);
  const [selectedGrant, setSelectedGrant] = useState<AuditorGrant | null>(null);
  const [grantDrawerOpen, setGrantDrawerOpen] = useState(false);
  const [grantSuccess, setGrantSuccess] = useState<string | null>(null);
  const [accessChecked, setAccessChecked] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [revokeTarget, setRevokeTarget] = useState<AuditorGrant | null>(null);

  const isAuditor = role === "auditor";
  const isFinance = role === "finance";
  const canManage = isFinance;

  const activeAuditorGrants = grants.filter(
    (grant) =>
      grant.status === "active" &&
      grant.auditorAddress.toLowerCase() === WALLETS.auditor.address.toLowerCase(),
  );
  const auditorPaymentIds = auditedPaymentIds;
  const currentGrant = activeAuditorGrants[0] ?? null;

  const visiblePayments = useMemo(() => {
    if (isAuditor) {
      if (!auditorGranted) return [];
      return payments.filter(
        (payment) =>
          auditorPaymentIds.includes(payment.id) &&
          payment.status === "reconciled" &&
          payment.amount !== null &&
          payment.amount !== undefined,
      );
    }
    let items = [...payments];
    const term = query.trim().toLowerCase();
    if (filter !== "all") {
      items = items.filter((payment) =>
        filter === "pending" ? payment.status === "pending" : payment.status === filter,
      );
    }
    if (term) {
      items = items.filter((payment) =>
        [
          payment.id,
          payment.streamId,
          payment.txHash,
          payment.recipientName,
          payment.recipientAddress,
          payment.senderAddress,
        ]
          .filter(Boolean)
          .some((value) => String(value).toLowerCase().includes(term)),
      );
    }
    return items;
  }, [auditorGranted, auditorPaymentIds, filter, isAuditor, payments, query]);

  const reconciled = payments.filter((payment) => payment.status === "reconciled");
  const accessibleTotals = isAuditor
    ? visiblePayments
    : reconciled;
  const totalSettled = accessibleTotals.reduce(
    (sum, payment) => sum + (payment.amount ?? 0),
    0,
  );
  const reconciledCount = isAuditor ? visiblePayments.length : reconciled.length;
  const pendingCount = isAuditor
    ? 0
    : payments.filter((payment) => payment.status === "pending").length;
  const restrictedCount = isAuditor
    ? Math.max(0, payments.length - visiblePayments.length)
    : payments.filter((payment) => payment.status === "restricted").length;
  const unauthorizedCount = isAuditor
    ? payments.filter(
        (payment) =>
          !auditorPaymentIds.includes(payment.id) &&
          payment.status === "reconciled",
      ).length
    : 0;

  const refresh = () => {
    setRefreshing(true);
    window.setTimeout(() => {
      setRefreshing(false);
      notify({
        title: "Goldsky state refreshed",
        body: "Latest indexed block: 68,423,811 · 0 new records pending approval.",
        tone: "success",
      });
    }, 750);
  };

  if (role === "employee") {
    return (
      <div className="insights-page insights-auditor-page">
        <div className="page-heading-row">
          <div>
            <p className="micro-label">UNDERFLOW Insights · Finance workspace</p>
            <h1>See what you&apos;re authorized to see.</h1>
            <p className="page-subtitle">
              Organization reconciliation belongs to the finance workspace. A personal wallet
              cannot retrieve organization payment records through this view.
            </p>
          </div>
        </div>

        <section className="auditor-status-panel">
          <div className="auditor-status-top">
            <div className="auditor-status-icon-wrap">
              <LockKeyhole size={22} />
            </div>
            <div>
              <p className="micro-label">Workspace access</p>
              <h2>Finance workspace required.</h2>
              <p>
                Personal wallets manage their own streams and earnings. Reconciliation and
                auditor grants remain separate, so no organization payment rows are returned
                to this view.
              </p>
            </div>
            <span className="auditor-lock-badge">
              <LockKeyhole size={15} />
              Personal wallet
            </span>
          </div>

          <div className="auditor-no-access-art" aria-hidden="true">
            <div className="no-access-line" />
            <span>UNDERFLOW / INSIGHTS</span>
            <div className="no-access-lock">
              <CircleDollarSign size={30} />
              <span>FINANCE ONLY</span>
            </div>
          </div>

          <div className="auditor-status-actions">
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => {
                setRole("finance");
                notify({
                  title: "Finance workspace active",
                  body: "You can now reconcile Acme Studio payments and manage auditor grants.",
                  tone: "success",
                });
              }}
            >
              <ShieldCheck size={15} />
              Open finance demo wallet
            </button>
            <a href="/docs#insights" className="btn btn-dark-outline">
              How permissions work
              <ArrowUpRight size={15} />
            </a>
          </div>

          <div className="auditor-operational-strip">
            <span><ShieldCheck size={14} /> Finance roles reconcile organization payments</span>
            <span><KeyRound size={14} /> Personal wallets never retrieve organization ledgers</span>
            <span><LockKeyhole size={14} /> Auditor access is limited to explicitly granted records</span>
          </div>
        </section>
      </div>
    );
  }

  if (isAuditor) {
    return (
      <div className="insights-page insights-auditor-page">
        <div className="page-heading-row">
          <div>
            <p className="micro-label">UNDERFLOW Insights · Auditor workspace</p>
            <h1>See what you&apos;re authorized to see.</h1>
            <p className="page-subtitle">
              Reporting access only. Auditor permissions never provide spending authority.
            </p>
          </div>
          <div className="page-heading-actions">
            <span className="auditor-wallet-pill">
              <span className="wallet-avatar wallet-avatar-sm">N</span>
              <span>
                <strong>{wallet.name}</strong>
                <small className="mono">{shortAddress(wallet.address)}</small>
              </span>
            </span>
          </div>
        </div>

        <section className="auditor-status-panel">
          <div className="auditor-status-top">
            <div className="auditor-status-icon-wrap">
              {auditorGranted ? <ShieldCheck size={22} /> : <LockKeyhole size={22} />}
            </div>
            <div>
              <p className="micro-label">Permission status</p>
              <h2>
                {auditorGranted
                  ? "Scoped reporting access is active."
                  : "Financial records are private."}
              </h2>
              <p>
                {auditorGranted
                  ? "This wallet may inspect only the settled payments explicitly included in the active UNDERFLOW grant."
                  : "This wallet does not have permission to inspect these payments. No financial rows are returned to your browser."}
              </p>
            </div>
            <span className={cn("auditor-lock-badge", auditorGranted && "is-unlocked")}>
              {auditorGranted ? <ShieldCheck size={15} /> : <LockKeyhole size={15} />}
              {auditorGranted ? "Authorized" : "Restricted"}
            </span>
          </div>

          {!auditorGranted && (
            <>
              <div className="auditor-no-access-art" aria-hidden="true">
                <div className="no-access-line" />
                <span>UNDERFLOW / INSIGHTS</span>
                <div className="no-access-lock">
                  <LockKeyhole size={30} />
                  <span>PRIVATE</span>
                </div>
              </div>
              <div className="auditor-status-actions">
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={() => {
                    setAccessChecked(true);
                    setAuditorGranted(false);
                    notify({
                      title: "Permission unchanged",
                      body: "This wallet has no active UNDERFLOW grant for the selected payments.",
                      tone: "warning",
                    });
                  }}
                >
                  <RefreshCw size={15} />
                  Check access again
                </button>
                <button
                  type="button"
                  className="btn btn-dark-outline"
                  onClick={async () => {
                    await navigator.clipboard.writeText(wallet.address);
                    notify({ title: "Wallet address copied", tone: "success" });
                  }}
                >
                  <Copy size={15} />
                  Copy wallet address
                </button>
                <a href="/docs#insights" className="btn btn-ghost">
                  How permissions work
                  <ArrowUpRight size={15} />
                </a>
              </div>
              <div className="auditor-operational-strip">
                <span><KeyRound size={14} /> Zama delegation controls cryptographic decryption</span>
                <span><ShieldCheck size={14} /> UNDERFLOW grants control scoped application retrieval</span>
                <span><LockKeyhole size={14} /> Auditor permissions grant no withdrawal rights</span>
              </div>
              {accessChecked && (
                <p className="auditor-check-note" role="status">
                  Checked against the current access registry. No active grant was found for{" "}
                  <span className="mono">{shortAddress(wallet.address)}</span>.
                </p>
              )}
            </>
          )}

          {auditorGranted && currentGrant && (
            <>
              <div className="auditor-grant-summary">
                <div>
                  <span>Authorized organization</span>
                  <strong>{currentGrant.organization}</strong>
                </div>
                <div>
                  <span>Granting wallet</span>
                  <strong className="mono">{shortAddress(currentGrant.authorizingWallet, 6, 5)}</strong>
                </div>
                <div>
                  <span>Grant ID</span>
                  <strong className="mono">{currentGrant.id}</strong>
                </div>
                <div>
                  <span>Expires</span>
                  <strong>{formatDate(currentGrant.expiresAt)}</strong>
                </div>
                <div>
                  <span>Permitted date range</span>
                  <strong>{currentGrant.dateFrom} → {currentGrant.dateTo}</strong>
                </div>
                <div>
                  <span>Authorized payments</span>
                  <strong>{visiblePayments.length} of {payments.length}</strong>
                </div>
              </div>

              <div className="auditor-scope-notice">
                <ShieldCheck size={16} />
                <p>
                  Only the {visiblePayments.length} payment{visiblePayments.length === 1 ? "" : "s"} listed below
                  are returned by the API. {unauthorizedCount} other reconciled payment
                  {unauthorizedCount === 1 ? " remains" : "s remain"} inaccessible.
                </p>
              </div>

              <div className="app-table-wrap insights-table-light">
                <table className="app-table">
                  <thead>
                    <tr>
                      <th>Date</th>
                      <th>Stream</th>
                      <th>Recipient</th>
                      <th className="align-right">Amount</th>
                      <th>Status</th>
                      <th>Transaction</th>
                      <th />
                    </tr>
                  </thead>
                  <tbody>
                    {visiblePayments.map((payment) => (
                      <tr key={payment.id}>
                        <td className="mono">{formatDate(payment.date)}</td>
                        <td><span className="stream-link-dark mono">#{payment.streamId}</span></td>
                        <td>
                          <span className="table-counterparty">
                            {payment.recipientName}
                            <small className="mono">{shortAddress(payment.recipientAddress)}</small>
                          </span>
                        </td>
                        <td className="align-right">
                          <strong><PrivateAmount amount={payment.amount ?? 0}/></strong>
                        </td>
                        <td><StatusBadge status="reconciled" /></td>
                        <td className="mono table-hash">{shortAddress(payment.txHash, 6, 4)}</td>
                        <td>
                          <button
                            type="button"
                            className="table-icon-button"
                            onClick={() => setSelectedPayment(payment)}
                            aria-label="Open payment details"
                          >
                            <ChevronRight size={16} />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="auditor-totals-row">
                <div>
                  <span>Authorized settled total</span>
                  <strong><PrivateAmount amount={totalSettled}/></strong>
                </div>
                <div>
                  <span>Coverage</span>
                  <strong>Partial · {visiblePayments.length} of {payments.length} records</strong>
                </div>
                <button
                  type="button"
                  className="btn btn-dark-outline btn-sm"
                  onClick={() => {
                    if (currentGrant) {
                      revokeGrant(currentGrant.id);
                    } else {
                      setAuditorGranted(false);
                    }
                    notify({
                      title: "Demo auditor access revoked",
                      body: "Subsequent protected queries are denied.",
                      tone: "warning",
                    });
                  }}
                >
                  <ShieldOff size={14} />
                  Simulate revocation
                </button>
              </div>
            </>
          )}
        </section>

        <div className="auditor-evidence-note">
          <FileCheck size={17} />
          <p>
            <strong>What this access does not include.</strong> Auditors cannot create streams,
            withdraw funds, cancel agreements, transfer ownership, change permissions or
            retrieve unrelated financial records. Revocation blocks future retrieval; it cannot
            erase evidence already copied.
          </p>
        </div>

        {selectedPayment && (
          <PaymentDrawer payment={selectedPayment} onClose={() => setSelectedPayment(null)} isAuditor />
        )}
      </div>
    );
  }

  return (
    <div className="insights-page">
      <div className="page-heading-row insights-heading-row">
        <div>
          <p className="micro-label">UNDERFLOW Insights · Acme Studio</p>
          <h1>See what you&apos;re authorized to see.</h1>
          <p className="page-subtitle">
            Reconcile confidential payments without exposing financial terms to the public.
          </p>
        </div>
        <div className="page-heading-actions">
          <button
            type="button"
            className="btn btn-dark-outline btn-sm"
            onClick={refresh}
            disabled={refreshing}
          >
            <RefreshCw size={14} className={refreshing ? "spin" : undefined} />
            Refresh
          </button>
          {canManage && (
            <button
              type="button"
              className="btn btn-primary btn-sm"
              onClick={() => {
                setGrantDrawerOpen(true);
                setGrantSuccess(null);
              }}
            >
              <Plus size={15} />
              Grant access
            </button>
          )}
        </div>
      </div>

      <div className="insights-summary-grid">
        <section className="insights-total-card graphite-card">
          <div className="insights-total-top">
            <div>
              <span className="micro-label">Authorized settled payments</span>
              <p className="insights-total-number"><PrivateAmount amount={totalSettled}/></p>
              <p className="insights-total-caption">
                {reconciledCount} verified withdrawals · December 2026
              </p>
            </div>
            <span className="insights-total-icon">
              <CircleDollarSign size={21} />
            </span>
          </div>
          <div className="coverage-bar-row">
            <span>Coverage</span>
            <strong>Partial · {reconciledCount} of {payments.length} records</strong>
          </div>
          <div className="coverage-track">
            <span style={{ width: `${(reconciledCount / payments.length) * 100}%` }} />
          </div>
          <p className="insights-total-note">
            <TriangleAlert size={14} />
            Inaccessible records are excluded, never treated as zero-value payments.
          </p>
        </section>

        <section className="insights-metric-stack">
          <div className="insights-metric-card graphite-card">
            <span className="insights-metric-icon"><BadgeCheck size={18} /></span>
            <div>
              <span className="micro-label">Reconciled payments</span>
              <strong>{reconciledCount}</strong>
              <small>Matched to stream lifecycle events</small>
            </div>
          </div>
          <div className="insights-metric-card graphite-card">
            <span className="insights-metric-icon insights-metric-amber"><Clock size={18} /></span>
            <div>
              <span className="micro-label">Pending records</span>
              <strong>{pendingCount + restrictedCount}</strong>
              <small>{restrictedCount} restricted · {pendingCount} indexing</small>
            </div>
          </div>
        </section>

        <section className="insights-pipeline-card graphite-card">
          <div className="pipeline-card-head">
            <div>
              <span className="micro-label">Pipeline health</span>
              <h3>Goldsky synchronization</h3>
            </div>
            <span className="pill pill-lime">
              <i className="dot dot-lime dot-pulse" />
              Synchronized
            </span>
          </div>
          <div className="pipeline-health-rows">
            <div>
              <span><Database size={14} /> Dataset</span>
              <strong className="mono">zama.decrypted_transfers</strong>
            </div>
            <div>
              <span><Activity size={14} /> Latest indexed block</span>
              <strong className="mono">68,423,811</strong>
            </div>
            <div>
              <span><Clock size={14} /> Last sync</span>
              <strong>12 seconds ago</strong>
            </div>
            <div>
              <span><LockKeyhole size={14} /> Delegate wallet</span>
              <strong className="mono">{shortAddress("0xD9A3E7C1B5F2846A0D3E9C2B6F8A4D1C7E5B9032")}</strong>
            </div>
          </div>
          <div className="pipeline-card-foot">
            <span><i className="dot dot-lime" /> 1 record awaiting indexing</span>
            <span>ERC-7984 · Chain 97</span>
          </div>
        </section>
      </div>

      <div className="insights-workspace sculpted-panel no-notch">
        <div className="insights-workspace-head">
          <div className="insights-tabs" role="tablist" aria-label="Insights sections">
            {[
              { id: "payments" as InsightTab, label: "Payments", count: payments.length },
              { id: "permissions" as InsightTab, label: "Permissions", count: grants.length },
              { id: "access-log" as InsightTab, label: "Access log", count: accessLog.length },
            ].map((item) => (
              <button
                key={item.id}
                type="button"
                role="tab"
                aria-selected={tab === item.id}
                className={cn("insights-tab", tab === item.id && "is-active")}
                onClick={() => setTab(item.id)}
              >
                {item.label}
                <span>{item.count}</span>
              </button>
            ))}
          </div>
          <span className="insights-role-chip">
            <ShieldCheck size={13} />
            Finance administrator
          </span>
        </div>

        {tab === "payments" && (
          <>
            <div className="insights-ledger-toolbar">
              <label className="insights-search">
                <Search size={16} />
                <input
                  type="search"
                  placeholder="Search stream ID, transaction hash, recipient"
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                />
              </label>
              <div className="insights-filter-pills" role="group" aria-label="Payment filters">
                {(["all", "reconciled", "pending", "restricted"] as PaymentFilter[]).map((item) => (
                  <button
                    key={item}
                    type="button"
                    className={cn("insights-filter-pill", filter === item && "is-active")}
                    onClick={() => setFilter(item)}
                  >
                    {item === "all" ? "All" : item.charAt(0).toUpperCase() + item.slice(1)}
                  </button>
                ))}
              </div>
            </div>

            <div className="app-table-wrap insights-ledger-table-wrap">
              <table className="app-table insights-ledger-table">
                <thead>
                  <tr>
                    <th>Date</th>
                    <th>Stream</th>
                    <th>Recipient</th>
                    <th className="align-right">Amount</th>
                    <th>Status</th>
                    <th>Transaction</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {visiblePayments.map((payment) => (
                    <tr
                      key={payment.id}
                      onClick={() => setSelectedPayment(payment)}
                      className="clickable-row"
                    >
                      <td className="mono">{formatDate(payment.date)}</td>
                      <td>
                        <span className="stream-link-dark mono">#{payment.streamId}</span>
                      </td>
                      <td>
                        <span className="table-counterparty">
                          {payment.recipientName}
                          <small className="mono">{shortAddress(payment.recipientAddress)}</small>
                        </span>
                      </td>
                      <td className="align-right">
                        {payment.amount === null ? (
                          <span className="amount-masked">••••••••</span>
                        ) : (
                          <strong><PrivateAmount amount={payment.amount}/></strong>
                        )}
                      </td>
                      <td>
                        <StatusBadge status={payment.status} />
                      </td>
                      <td className="mono table-hash">{shortAddress(payment.txHash, 6, 4)}</td>
                      <td>
                        <button
                          type="button"
                          className="table-icon-button"
                          onClick={(event) => {
                            event.stopPropagation();
                            setSelectedPayment(payment);
                          }}
                          aria-label={`Open payment ${payment.id}`}
                        >
                          <ChevronRight size={16} />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="insights-ledger-foot">
              <span>
                <LockKeyhole size={13} />
                Restricted rows are excluded from totals until delegation is verified and
                reprocessing succeeds.
              </span>
              <span className="mono">
                {visiblePayments.length} visible rows
              </span>
            </div>
          </>
        )}

        {tab === "permissions" && (
          <div className="permissions-tab">
            <div className="permissions-intro-row">
              <div>
                <p className="micro-label">Scoped auditor access</p>
                <h2>Control who can see your payments.</h2>
                <p>
                  Grants operate at the application layer. They determine which settled
                  records an auditor can retrieve through UNDERFLOW; Zama delegation controls
                  protocol decryption separately.
                </p>
              </div>
              <button
                type="button"
                className="btn btn-primary btn-sm"
                onClick={() => setGrantDrawerOpen(true)}
              >
                <Plus size={15} />
                Grant access
              </button>
            </div>

            <div className="grants-list">
              {grants.map((grant) => (
                <article key={grant.id} className={cn("grant-card", grant.status === "revoked" && "is-revoked")}>
                  <div className="grant-card-top">
                    <div className="grant-auditor">
                      <span className="grant-avatar">{grant.auditorName.charAt(0)}</span>
                      <div>
                        <strong>{grant.auditorName}</strong>
                        <span className="mono">{shortAddress(grant.auditorAddress, 6, 5)}</span>
                      </div>
                    </div>
                    <span className={cn("grant-status", grant.status === "active" ? "is-active" : "is-revoked")}>
                      {grant.status === "active" ? <ShieldCheck size={13} /> : <ShieldOff size={13} />}
                      {grant.status === "active" ? "Active" : "Revoked"}
                    </span>
                  </div>
                  <div className="grant-scope-grid">
                    <div>
                      <span>Authorized payments</span>
                      <strong>{grant.paymentIds.length} selected record{grant.paymentIds.length === 1 ? "" : "s"}</strong>
                    </div>
                    <div>
                      <span>Period</span>
                      <strong>{grant.dateFrom} → {grant.dateTo}</strong>
                    </div>
                    <div>
                      <span>Expires</span>
                      <strong>{formatDate(grant.expiresAt)}</strong>
                    </div>
                    <div>
                      <span>Token</span>
                      <strong>{grant.token}</strong>
                    </div>
                  </div>
                  <div className="grant-card-foot">
                    <span>
                      <LockKeyhole size={13} />
                      No spending or withdrawal rights
                    </span>
                    <div className="grant-card-actions">
                      <button type="button" className="text-link text-link-dark" onClick={() => setSelectedGrant(grant)}>
                        View scope
                      </button>
                      {grant.status === "active" && (
                        <button
                          type="button"
                          className="grant-revoke-btn"
                          onClick={() => setRevokeTarget(grant)}
                        >
                          Revoke
                        </button>
                      )}
                    </div>
                  </div>
                </article>
              ))}
            </div>

            <div className="permissions-boundary-note">
              <KeyRound size={17} />
              <p>
                <strong>Two separate layers.</strong> Revoking an UNDERFLOW grant blocks future
                retrieval through this application. If the auditor was also granted protocol
                delegation, that delegation must be revoked separately through the protocol
                mechanism.
              </p>
            </div>
          </div>
        )}

        {tab === "access-log" && (
          <div className="access-log-tab">
            <div className="access-log-head">
              <div>
                <p className="micro-label">Observable activity</p>
                <h2>Application &amp; pipeline access history</h2>
                <p>
                  A record of observable UNDERFLOW and pipeline activity. Independent
                  decryption performed outside this application may not appear here.
                </p>
              </div>
              <div className="access-log-legend">
                <span><i className="dot dot-lime" /> Allowed</span>
                <span><i className="dot dot-amber" /> Pending</span>
                <span><i className="dot dot-danger" /> Denied / failed</span>
              </div>
            </div>

            <div className="access-log-table-wrap">
              <table className="access-log-table">
                <thead>
                  <tr>
                    <th>UTC time</th>
                    <th>Actor</th>
                    <th>Action</th>
                    <th>Resource</th>
                    <th>Result</th>
                    <th>Source</th>
                  </tr>
                </thead>
                <tbody>
                  {accessLog.map((event) => (
                    <tr key={event.id}>
                      <td className="mono">{formatDateTime(event.timestamp)}</td>
                      <td>
                        <span className="log-actor">
                          <span className={cn("log-actor-mark", event.processingSource !== "application" && "is-pipeline")}>
                            {event.actor.charAt(0).toUpperCase()}
                          </span>
                          {event.actor}
                        </span>
                      </td>
                      <td>{event.action}</td>
                      <td className="mono">{event.resource}</td>
                      <td>
                        <span className={cn(
                          "log-result",
                          event.result === "allowed" && "is-allowed",
                          event.result === "denied" && "is-denied",
                          event.result === "failed" && "is-failed",
                        )}>
                          {event.result}
                        </span>
                      </td>
                      <td>
                        <span className="log-source">
                          {event.source}
                          {event.txHash && <small className="mono">{shortAddress(event.txHash, 4, 4)}</small>}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>

      {selectedPayment && (
        <PaymentDrawer
          payment={selectedPayment}
          onClose={() => setSelectedPayment(null)}
          isAuditor={false}
        />
      )}

      {selectedGrant && (
        <div className="modal-backdrop" role="presentation" onClick={() => setSelectedGrant(null)}>
          <div className="action-modal" role="dialog" aria-modal="true" onClick={(event) => event.stopPropagation()}>
            <div className="action-modal-head">
              <div>
                <p className="micro-label">Grant {selectedGrant.id}</p>
                <h3>{selectedGrant.auditorName}</h3>
              </div>
              <button type="button" className="modal-close" onClick={() => setSelectedGrant(null)} aria-label="Close">
                <X size={18} />
              </button>
            </div>
            <div className="modal-detail-list">
              <div><span>Auditor address</span><strong className="mono">{shortAddress(selectedGrant.auditorAddress, 8, 6)}</strong></div>
              <div><span>Organization</span><strong>{selectedGrant.organization}</strong></div>
              <div><span>Scope</span><strong>{selectedGrant.paymentIds.length} payment records</strong></div>
              <div><span>Streams</span><strong>{selectedGrant.streamIds.map((id) => `#${id}`).join(", ")}</strong></div>
              <div><span>Date range</span><strong>{selectedGrant.dateFrom} → {selectedGrant.dateTo}</strong></div>
              <div><span>Created</span><strong>{formatDateTime(selectedGrant.createdAt)} UTC</strong></div>
              <div><span>Expires</span><strong>{formatDateTime(selectedGrant.expiresAt)} UTC</strong></div>
              <div><span>Grant transaction</span><strong className="mono">{shortAddress(selectedGrant.grantTx, 6, 5)}</strong></div>
            </div>
            {selectedGrant.status === "active" && (
              <button
                type="button"
                className="btn btn-danger btn-full"
                onClick={() => {
                  setSelectedGrant(null);
                  setRevokeTarget(selectedGrant);
                }}
              >
                <ShieldOff size={15} />
                Revoke this grant
              </button>
            )}
          </div>
        </div>
      )}

      {grantDrawerOpen && (
        <GrantDrawer
          onClose={() => setGrantDrawerOpen(false)}
          onGrant={(input) => {
            const grant = grantAccess(input);
            setGrantSuccess(grant.id);
            setTab("permissions");
            notify({
              title: "Auditor access granted",
              body: `${input.auditorName} can retrieve ${input.paymentIds.length} selected record${input.paymentIds.length === 1 ? "" : "s"}.`,
              tone: "success",
            });
          }}
          successGrant={grantSuccess}
          payments={payments}
        />
      )}

      {revokeTarget && (
        <div className="modal-backdrop" role="presentation" onClick={() => setRevokeTarget(null)}>
          <div className="action-modal" role="dialog" aria-modal="true" onClick={(event) => event.stopPropagation()}>
            <div className="action-modal-head">
              <div>
                <p className="micro-label">Revoke access</p>
                <h3>Revoke {revokeTarget.auditorName}?</h3>
              </div>
              <button type="button" className="modal-close" onClick={() => setRevokeTarget(null)} aria-label="Close">
                <X size={18} />
              </button>
            </div>
            <div className="modal-detail-list">
              <div><span>Affected records</span><strong>{revokeTarget.paymentIds.length} payment records</strong></div>
              <div><span>Future protected queries</span><strong>Will be rejected</strong></div>
              <div><span>Active reporting sessions</span><strong>Invalidated immediately</strong></div>
              <div><span>Previously retrieved information</span><strong>Cannot be erased</strong></div>
            </div>
            <div className="modal-explainer modal-explainer-warning">
              <ShieldOff size={16} />
              <p>
                Revoking application access does not remove an independent protocol-level
                delegation. The auditor&apos;s ability to decrypt outside UNDERFLOW is
                controlled separately.
              </p>
            </div>
            <button
              type="button"
              className="btn btn-danger btn-full"
              onClick={() => {
                const result = revokeGrant(revokeTarget.id);
                setRevokeTarget(null);
                notify({
                  title: result.ok ? "Auditor access revoked" : "Could not revoke access",
                  body: result.message,
                  tone: result.ok ? "warning" : "danger",
                });
              }}
            >
              <ShieldOff size={15} />
              Confirm revocation
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

function PaymentDrawer({
  payment,
  onClose,
  isAuditor,
}: {
  payment: PaymentRecord;
  onClose: () => void;
  isAuditor: boolean;
}) {
  const [copied, setCopied] = useState(false);
  return (
    <div className="drawer-backdrop" role="presentation" onClick={onClose}>
      <aside
        className="payment-drawer"
        role="dialog"
        aria-modal="true"
        aria-labelledby="payment-drawer-title"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="drawer-head">
          <div>
            <p className="micro-label">{isAuditor ? "Authorized record" : "Settlement detail"}</p>
            <h2 id="payment-drawer-title">Stream #{payment.streamId}</h2>
          </div>
          <button type="button" className="modal-close modal-close-dark" onClick={onClose} aria-label="Close details">
            <X size={18} />
          </button>
        </div>

        <div className="drawer-amount-block">
          <span>Decrypted payment</span>
          <div>
            {payment.amount === null ? (
              <strong className="mono">••••••••</strong>
            ) : (
              <strong><PrivateAmount amount={payment.amount}/></strong>
            )}
            <StatusBadge status={payment.status} />
          </div>
          <p>{payment.note}</p>
        </div>

        <div className="drawer-section">
          <p className="micro-label">Transaction evidence</p>
          <div className="drawer-detail-list">
            <div>
              <span>Transaction hash</span>
              <strong className="mono">{shortAddress(payment.txHash, 8, 6)}</strong>
              <button
                type="button"
                className="copy-inline"
                onClick={async () => {
                  await navigator.clipboard.writeText(payment.txHash);
                  setCopied(true);
                  window.setTimeout(() => setCopied(false), 1500);
                }}
                aria-label="Copy transaction hash"
              >
                {copied ? <Check size={13} /> : <Copy size={13} />}
              </button>
            </div>
            <div><span>Block number</span><strong className="mono">{payment.blockNumber.toLocaleString("en-US")}</strong></div>
            <div><span>Log index</span><strong className="mono">{payment.logIndex}</strong></div>
            <div><span>Settlement timestamp</span><strong>{formatDateTime(payment.date)} UTC</strong></div>
            <div><span>Token contract</span><strong className="mono">{shortAddress(payment.tokenContract, 6, 5)}</strong></div>
            <div><span>Sender</span><strong className="mono">{shortAddress(payment.senderAddress, 6, 5)}</strong></div>
            <div><span>Recipient</span><strong className="mono">{shortAddress(payment.recipientAddress, 6, 5)}</strong></div>
          </div>
        </div>

        <div className="drawer-section">
          <p className="micro-label">Authorization &amp; indexing</p>
          <div className="drawer-detail-list">
            <div><span>Delegating wallet</span><strong className="mono">{shortAddress(payment.delegatingWallet, 6, 5)}</strong></div>
            <div><span>Authorization source</span><strong>Zama delegation + UNDERFLOW grant</strong></div>
            <div>
              <span>Indexing timestamp</span>
              <strong>{payment.indexedAt ? `${formatDateTime(payment.indexedAt)} UTC` : "Pending"}</strong>
            </div>
            <div>
              <span>Reconciliation result</span>
              <strong>{payment.status === "reconciled" ? "Matched by receipt + log index" : "Awaiting reconciliation"}</strong>
            </div>
          </div>
        </div>

        <div className="drawer-section">
          <p className="micro-label">Application activity</p>
          <p className="drawer-activity-note">{payment.activity}</p>
        </div>

        <div className="drawer-actions">
          <a
            href={`https://testnet.bscscan.com/tx/${payment.txHash}`}
            target="_blank"
            rel="noreferrer"
            className="btn btn-primary btn-full"
          >
            Verify on BscScan
            <ExternalLink size={15} />
          </a>
          <button type="button" className="btn btn-dark-outline btn-full" onClick={onClose}>
            Close
          </button>
        </div>
      </aside>
    </div>
  );
}

function GrantDrawer({
  onClose,
  onGrant,
  successGrant,
  payments,
}: {
  onClose: () => void;
  onGrant: (input: {
    auditorName: string;
    auditorAddress: string;
    paymentIds: string[];
    streamIds: string[];
    dateFrom: string;
    dateTo: string;
    expiresAt: string;
  }) => void;
  successGrant: string | null;
  payments: PaymentRecord[];
}) {
  const [auditorName, setAuditorName] = useState("");
  const [auditorAddress, setAuditorAddress] = useState("");
  const [selectedPayments, setSelectedPayments] = useState<string[]>([]);
  const [dateFrom, setDateFrom] = useState("2026-12-01");
  const [dateTo, setDateTo] = useState("2026-12-31");
  const [expiresAt, setExpiresAt] = useState("2027-01-15");
  const [error, setError] = useState("");
  const eligible = payments.filter((payment) => payment.status === "reconciled" && payment.amount !== null);

  const submit = () => {
    if (!isAddressLike(auditorAddress)) {
      setError("Enter a valid auditor wallet address.");
      return;
    }
    if (selectedPayments.length === 0) {
      setError("Select at least one settled payment record.");
      return;
    }
    if (!dateFrom || !dateTo || !expiresAt || eligible.some(p => selectedPayments.includes(p.id) &&
        (p.date.slice(0,10) < dateFrom || p.date.slice(0,10) > dateTo))) {
      setError("Choose dates that cover all selected settlements."); return;
    }
    if (new Date(dateTo) < new Date(dateFrom)) {
      setError("The ending date must not be before the starting date.");
      return;
    }
    if (new Date(expiresAt+"T23:59:00Z") < new Date()) {
      setError("Access expiration must be in the future.");
      return;
    }
    const streamIds = Array.from(
      new Set(
        payments
          .filter((payment) => selectedPayments.includes(payment.id))
          .map((payment) => payment.streamId),
      ),
    );
    onGrant({
      auditorName: auditorName.trim() || "External auditor",
      auditorAddress: auditorAddress.trim(),
      paymentIds: selectedPayments,
      streamIds,
      dateFrom,
      dateTo,
      expiresAt: new Date(`${expiresAt}T23:59:00.000Z`).toISOString(),
    });
  };

  return (
    <div className="drawer-backdrop" role="presentation" onClick={onClose}>
      <aside
        className="grant-drawer"
        role="dialog"
        aria-modal="true"
        aria-labelledby="grant-drawer-title"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="drawer-head">
          <div>
            <p className="micro-label">Scoped reporting permission</p>
            <h2 id="grant-drawer-title">{successGrant ? "Access granted." : "Grant auditor access"}</h2>
          </div>
          <button type="button" className="modal-close modal-close-dark" onClick={onClose} aria-label="Close">
            <X size={18} />
          </button>
        </div>

        {successGrant ? (
          <div className="grant-success">
            <span className="grant-success-icon">
              <Check size={24} />
            </span>
            <h3>Grant registered.</h3>
            <p>
              The auditor can now retrieve only the selected payment records through
              UNDERFLOW. The grant is recorded in the access log and can be revoked at any time.
            </p>
            <div className="grant-success-id">
              <span>Grant ID</span>
              <strong className="mono">{successGrant}</strong>
            </div>
            <button type="button" className="btn btn-primary btn-full" onClick={onClose}>
              Done
            </button>
          </div>
        ) : (
          <>
            <div className="grant-form-section">
              <p className="micro-label">Auditor information</p>
              <label className="drawer-field">
                <span>Display name</span>
                <input
                  type="text"
                  placeholder="e.g. Northline Audit"
                  value={auditorName}
                  onChange={(event) => setAuditorName(event.target.value)}
                />
              </label>
              <label className="drawer-field">
                <span>Auditor wallet address</span>
                <input
                  type="text"
                  className="mono"
                  placeholder="0x…"
                  value={auditorAddress}
                  onChange={(event) => {
                    setAuditorAddress(event.target.value);
                    setError("");
                  }}
                />
              </label>
              <button
                type="button"
                className="btn btn-dark-outline btn-sm grant-demo-auditor"
                onClick={() => {
                  setAuditorName(WALLETS.auditor.name);
                  setAuditorAddress(WALLETS.auditor.address);
                  setError("");
                }}
              >
                <Users size={14} />
                Use demo auditor
              </button>
            </div>

            <div className="grant-form-section">
              <p className="micro-label">Select settled payments</p>
              <div className="payment-checklist">
                {eligible.map((payment) => {
                  const checked = selectedPayments.includes(payment.id);
                  return (
                    <button
                      key={payment.id}
                      type="button"
                      className={cn("payment-check-item", checked && "is-checked")}
                      onClick={() =>
                        setSelectedPayments((items) =>
                          checked
                            ? items.filter((id) => id !== payment.id)
                            : [...items, payment.id],
                        )
                      }
                    >
                      <span className="payment-check-box">{checked && <Check size={13} />}</span>
                      <span className="payment-check-main">
                        <strong>#{payment.streamId} · {payment.recipientName}</strong>
                        <small>{formatDate(payment.date)} · <PrivateAmount amount={payment.amount ?? 0}/></small>
                      </span>
                      <span className="mono">{shortAddress(payment.txHash, 5, 4)}</span>
                    </button>
                  );
                })}
              </div>
              <p className="grant-selection-note">
                This initial demo grant can include individual reconciled payments. Other
                records remain inaccessible to the auditor.
              </p>
            </div>

            <div className="grant-form-section">
              <p className="micro-label">Access window</p>
              <div className="drawer-date-grid">
                <label className="drawer-field">
                  <span>Reporting starts</span>
                  <input type="date" value={dateFrom} onChange={(event) => setDateFrom(event.target.value)} />
                </label>
                <label className="drawer-field">
                  <span>Reporting ends</span>
                  <input type="date" value={dateTo} onChange={(event) => setDateTo(event.target.value)} />
                </label>
                <label className="drawer-field drawer-field-full">
                  <span>Access expiration</span>
                  <input type="date" value={expiresAt} onChange={(event) => setExpiresAt(event.target.value)} />
                </label>
              </div>
            </div>

            <div className="grant-review-box">
              <div>
                <span>Who receives access</span>
                <strong>{auditorName || "External auditor"} · {auditorAddress ? shortAddress(auditorAddress) : "address pending"}</strong>
              </div>
              <div>
                <span>What they can retrieve</span>
                <strong>{selectedPayments.length} selected payment record{selectedPayments.length === 1 ? "" : "s"} · cUSDC</strong>
              </div>
              <div>
                <span>How long access lasts</span>
                <strong>Until {expiresAt ? formatDate(expiresAt) : "—"} · {dateFrom} → {dateTo}</strong>
              </div>
              <div>
                <span>What they cannot do</span>
                <strong>Withdraw · cancel · transfer · change permissions</strong>
              </div>
              <div>
                <span>Layer affected</span>
                <strong>UNDERFLOW application access only</strong>
              </div>
            </div>

            {error && <p className="modal-error" role="alert">{error}</p>}

            <div className="grant-drawer-foot">
              <button type="button" className="btn btn-dark-outline" onClick={onClose}>
                Cancel
              </button>
              <button type="button" className="btn btn-primary" onClick={submit}>
                <ShieldCheck size={15} />
                Sign &amp; grant access
              </button>
            </div>
          </>
        )}
      </aside>
    </div>
  );
}
