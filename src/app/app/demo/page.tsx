"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import {
  ArrowDownLeft,
  ArrowRight,
  ArrowUpRight,
  CalendarRange,
  Check,
  Eye,
  EyeOff,
  History,
  LockKeyhole,
  Plus,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Wallet,
} from "lucide-react";
import { useApp } from "@/lib/app-context";
import { useNow } from "@/lib/use-now";
import {
  DEMO_NOW,
  directionForWallet,
  getStreamMetrics,
  getStreamProgress,
  streamForWallet,
} from "@/lib/data";
import {
  cn,
  formatDate,
  formatDateTime,
  formatNumber,
  formatRelative,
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

const QUICK_CARDS = [
  { label: "New stream", href: "/app/demo/streams/new", icon: Plus, description: "Put money in motion" },
  { label: "Incoming", href: "/app/demo/streams?tab=incoming", icon: ArrowDownLeft, description: "Review earnings" },
  { label: "Outgoing", href: "/app/demo/streams?tab=outgoing", icon: ArrowUpRight, description: "Manage agreements" },
  { label: "Insights", href: "/app/demo/insights", icon: ShieldCheck, description: "Finance visibility" },
];

export default function OverviewPage() {
  const {
    role, funds,
    wallet,
    streams,
    activity,
    privacyMode,
    balanceRevealed,
    setBalanceRevealed,
    decryptedAt,
    notify,
    auditorGranted,
  } = useApp();
  const now = useNow(true, 1000);
  const instant = useMemo(() => new Date(now), [now]);
  const [refreshing, setRefreshing] = useState(false);

  const personalStreams = useMemo(
    () => streams.filter((stream) => streamForWallet(stream, role)),
    [role, streams],
  );
  const incoming = personalStreams.filter(
    (stream) => directionForWallet(stream, role) === "incoming",
  );
  const outgoing = personalStreams.filter(
    (stream) => directionForWallet(stream, role) === "outgoing",
  );

  const metricsRows = incoming.map((stream) => ({
    stream,
    metrics: getStreamMetrics(stream, instant),
  }));
  const activeIncoming = metricsRows.filter(({ stream }) => stream.status === "active");
  const totalConfirmedAccrued = metricsRows.reduce((sum, row) => sum + row.metrics.accrued, 0);
  const totalWithdrawn = incoming.reduce((sum, stream) => sum + stream.withdrawn, 0);
  const withdrawable = metricsRows.reduce((sum, row) => sum + row.metrics.withdrawable, 0);
  const perSecond = activeIncoming.reduce((sum, row) => sum + row.metrics.ratePerSecond, 0);
  const revealed = !privacyMode && balanceRevealed;

  const counts = {
    activeIncoming: incoming.filter((stream) => stream.status === "active").length,
    activeOutgoing: outgoing.filter((stream) => stream.status === "active").length,
    scheduled: personalStreams.filter((stream) => stream.status === "scheduled").length,
    paused: personalStreams.filter((stream) => stream.status === "paused").length,
    completed: personalStreams.filter((stream) => stream.status === "completed").length,
  };

  const recentActivity = activity.slice(0, 5);

  const refresh = () => {
    setRefreshing(true);
    window.setTimeout(() => {
      setRefreshing(false);
      notify({
        title: "Balances refreshed",
        body: "Confirmed state is up to date with BNB Smart Chain testnet.",
        tone: "success",
      });
    }, 700);
  };

  const greeting =
    role === "finance" ? "Good afternoon, Finance." : `Good afternoon, ${wallet.name.split(" ")[0]}.`;

  return (
    <div className="overview-page">
      <div className="page-heading-row">
        <div>
          <p className="micro-label">Personal overview · BSC Testnet</p>
          <h1>{greeting}</h1>
          <p className="page-subtitle">
            {activeIncoming.length > 0
              ? "Your demo earnings are flowing."
              : "You’re using a demo wallet."}
          </p>
        </div>
        <div className="page-heading-actions">
          {process.env.NODE_ENV==="development"&&<Link prefetch={false} className="btn btn-dark-outline btn-sm" href="/app/demo/launch">Launch demo ↗</Link>}
          <button
            type="button"
            className="btn btn-dark-outline btn-sm"
            onClick={refresh}
            disabled={refreshing}
          >
            <RefreshCw size={14} className={refreshing ? "spin" : undefined} />
            Refresh
          </button>
          <Link prefetch={false} href="/app/demo/streams/new" className="btn btn-primary btn-sm">
            <Plus size={15} />
            Create stream
          </Link>
        </div>
      </div>

      <div className="dashboard-top-grid">
        <section className="earnings-hero-card graphite-card">
          <FlowHeaderDecoration />
          <div className="earnings-hero-top">
            <div>
              <span className="micro-label">Available to withdraw · estimated live</span>
              <div className="earnings-big">
                {revealed ? (
                  <span className="financial-tabular">{formatNumber(withdrawable, 6)}</span>
                ) : (
                  <span className="financial-tabular">••••••••</span>
                )}
                <small>cUSDC</small>
              </div>
            </div>
            <button
              type="button"
              className="app-icon-btn app-icon-btn-dark"
              onClick={() => setBalanceRevealed(!balanceRevealed)}
              aria-label={balanceRevealed ? "Hide balance" : "Reveal balance"}
            >
              {balanceRevealed ? <EyeOff size={17} /> : <Eye size={17} />}
            </button>
          </div>

          <div className="earnings-hero-line">
            <EarningsLines active={activeIncoming.length > 0} />
          </div>

          <div className="earnings-hero-meta">
            <div>
              <span className="live-dot-wrap">
                <i className={cn("dot", activeIncoming.length > 0 ? "dot-lime dot-pulse" : "dot-muted")} />
                {activeIncoming.length} active {activeIncoming.length === 1 ? "stream" : "streams"}
              </span>
              <span>
                Last confirmed{" "}
                {decryptedAt ? formatRelative(decryptedAt, new Date(DEMO_NOW)) : "not yet"}
              </span>
            </div>
            <div className="earnings-rate">
              <span>{formatNumber(perSecond, 6)} cUSDC / sec</span>
              <span className="mono">LOCAL ESTIMATE</span>
            </div>
          </div>

          <div className="earnings-hero-actions">
            <Link prefetch={false} href="/app/demo/streams?tab=incoming" className="btn btn-primary">
              Withdraw earnings
              <ArrowRight size={16} />
            </Link>
            <Link prefetch={false} href="/app/demo/streams" className="btn btn-dark-outline">
              View streams
            </Link>
          </div>
        </section>

        <aside className="balance-panel graphite-card">
          <div className="balance-panel-top">
            <div>
              <span className="micro-label">Confidential balance</span>
              <h2 className="balance-amount">
                <ConfidentialValue
                  value={funds.confidential}
                  revealed={revealed}
                  suffix="cUSDC"
                  decimals={2}
                />
              </h2>
            </div>
            <span className="token-chip">cUSDC</span>
          </div>

          <div className="balance-panel-rows">
            <div>
              <span>Total withdrawn</span>
              <strong>
                <ConfidentialValue value={totalWithdrawn} revealed={revealed} suffix="" decimals={2} />
              </strong>
            </div>
            <div>
              <span>Confirmed accrued</span>
              <strong>
                <ConfidentialValue value={totalConfirmedAccrued} revealed={revealed} suffix="" decimals={2} />
              </strong>
            </div>
            <div>
              <span>Gas balance</span>
              <strong>0.1842 tBNB</strong>
            </div>
          </div>

          <div className="balance-panel-actions">
            <Link prefetch={false} href="/app/demo/assets" className="btn btn-dark-outline btn-sm btn-full">
              <Wallet size={15} />
              Manage tokens
            </Link>
            <Link prefetch={false} href="/app/demo/assets" className="app-icon-btn app-icon-btn-dark" aria-label="Token details">
              <ArrowUpRight size={16} />
            </Link>
          </div>
        </aside>
      </div>

      <div className="dashboard-summary-strip" role="region" aria-label="Account summary" tabIndex={0}>
        {[
          { label: "Active incoming", value: counts.activeIncoming, tone: "lime" },
          { label: "Active outgoing", value: counts.activeOutgoing, tone: "default" },
          { label: "Scheduled", value: counts.scheduled, tone: "default" },
          { label: "Paused", value: counts.paused, tone: "amber" },
          { label: "Completed", value: counts.completed, tone: "default" },
        ].map((item) => (
          <div key={item.label} className="summary-strip-item">
            <span className={cn("summary-strip-mark", item.tone === "lime" && "is-lime", item.tone === "amber" && "is-amber")} />
            <div>
              <strong>{item.value}</strong>
              <span>{item.label}</span>
            </div>
          </div>
        ))}
      </div>

      <section className="schedule-card graphite-card">
        <div className="card-heading-row">
          <div>
            <p className="micro-label">Active schedule</p>
            <h3>What is flowing now</h3>
          </div>
          <Link prefetch={false} href="/app/demo/streams" className="text-link">
            Open directory
            <ArrowUpRight size={14} />
          </Link>
        </div>

        <div className="schedule-timeline">
          <div className="schedule-date-row">
            <span>DEC 01</span>
            <span>DEC 10</span>
            <span>DEC 20</span>
            <span>DEC 31</span>
          </div>
          <div className="schedule-rows">
            {personalStreams.slice(0, 4).map((stream) => {
              const progress = getStreamProgress(stream, instant);
              const counterparty =
                directionForWallet(stream, role) === "incoming"
                  ? stream.senderName
                  : stream.recipientName;
              return (
                <Link prefetch={false}
                  key={stream.id}
                  href={`/app/demo/streams/${stream.id}`}
                  className="schedule-row"
                >
                  <div className="schedule-row-label">
                    <span className="schedule-row-name">{counterparty}</span>
                    <span className="schedule-row-id mono">#{stream.id}</span>
                  </div>
                  <div className="schedule-track">
                    {[25, 50, 75].map((pos) => (
                      <i key={pos} className="schedule-grid-line" style={{ left: `${pos}%` }} />
                    ))}
                    <div
                      className={cn(
                        "schedule-bar",
                        stream.status === "paused" && "is-paused",
                        stream.status === "scheduled" && "is-scheduled",
                      )}
                      style={{ width: `${Math.max(8, progress * 100)}%` }}
                    >
                      <span className="schedule-bar-fill" />
                    </div>
                  </div>
                </Link>
              );
            })}
          </div>
        </div>
      </section>

      <div className="dashboard-lower-grid">
        <section className="recent-streams-card sculpted-light-card">
          <div className="card-heading-row card-heading-row-light">
            <div>
              <p className="micro-label">Stream directory</p>
              <h3>Active agreements</h3>
            </div>
            <Link prefetch={false} href="/app/demo/streams" className="text-link text-link-dark">
              View all
              <ArrowUpRight size={14} />
            </Link>
          </div>

          <div className="app-table-wrap">
            <table className="app-table">
              <thead>
                <tr>
                  <th>Stream</th>
                  <th>Counterparty</th>
                  <th>Progress</th>
                  <th className="align-right">Amount</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {personalStreams.slice(0, 5).map((stream) => {
                  const progress = getStreamProgress(stream, instant);
                  const metrics = getStreamMetrics(stream, instant);
                  const direction = directionForWallet(stream, role);
                  return (
                    <tr key={stream.id}>
                      <td>
                        <Link prefetch={false} href={`/app/demo/streams/${stream.id}`} className="table-stream-link">
                          <span className="stream-number mono">#{stream.id}</span>
                          <span>{stream.label ?? "Confidential stream"}</span>
                        </Link>
                      </td>
                      <td>
                        <span className="table-counterparty">
                          {direction === "incoming" ? stream.senderName : stream.recipientName}
                          <small className="mono">
                            {shortAddress(
                              direction === "incoming"
                                ? stream.senderAddress
                                : stream.recipientAddress,
                            )}
                          </small>
                        </span>
                      </td>
                      <td>
                        <div className="table-progress">
                          <ProgressBar
                            value={progress}
                            tone={stream.status === "paused" ? "amber" : "lime"}
                          />
                          <span>{Math.round(progress * 100)}%</span>
                        </div>
                      </td>
                      <td className="align-right">
                        <ConfidentialValue
                          value={metrics.withdrawable}
                          revealed={revealed}
                          suffix=""
                          decimals={2}
                        />
                      </td>
                      <td>
                        <StatusBadge status={stream.status} />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>

        <aside className="overview-side-column">
          <section className="quick-actions-card graphite-card">
            <div className="card-heading-row">
              <div>
                <p className="micro-label">Quick actions</p>
                <h3>Move next</h3>
              </div>
              <Sparkles size={17} className="card-accent-icon" />
            </div>
            <div className="quick-actions-grid">
              {QUICK_CARDS.map((action) => {
                const Icon = action.icon;
                return (
                  <Link prefetch={false} key={action.label} href={action.href} className="quick-action">
                    <span>
                      <Icon size={16} />
                    </span>
                    <div>
                      <strong>{action.label}</strong>
                      <small>{action.description}</small>
                    </div>
                    <ArrowUpRight size={14} />
                  </Link>
                );
              })}
            </div>
          </section>

          <section className="auditor-callout-card">
            {role === "auditor" ? (
              <>
                <span className="auditor-callout-icon">
                  <LockKeyhole size={18} />
                </span>
                <div>
                  <p className="micro-label">Auditor access</p>
                  <h3>{auditorGranted ? "Scoped access active" : "Financial records are private"}</h3>
                  <p>
                    {auditorGranted
                      ? "Only payments explicitly included in your grant are returned."
                      : "Open Insights to inspect your permission status or request access."}
                  </p>
                </div>
                <Link prefetch={false} href="/app/demo/insights" className="btn btn-primary btn-sm btn-full">
                  Open Insights
                </Link>
              </>
            ) : (
              <>
                <span className="auditor-callout-icon">
                  <ShieldCheck size={18} />
                </span>
                <div>
                  <p className="micro-label">Permissioned visibility</p>
                  <h3>Control who can see your payments.</h3>
                  <p>
                    Grant an auditor access to specific settled payments and revoke it
                    at any time.
                  </p>
                </div>
                <Link prefetch={false} href="/app/demo/insights" className="btn btn-secondary btn-sm btn-full">
                  Open Insights
                  <ArrowUpRight size={15} />
                </Link>
              </>
            )}
          </section>
        </aside>
      </div>

      <section className="activity-preview-card graphite-card">
        <div className="card-heading-row">
          <div>
            <p className="micro-label">Recent activity</p>
            <h3>Latest financial actions</h3>
          </div>
          <Link prefetch={false} href="/app/demo/activity" className="text-link">
            Full history
            <ArrowUpRight size={14} />
          </Link>
        </div>
        <div className="activity-preview-list">
          {recentActivity.map((item) => (
            <div key={item.id} className="activity-preview-row">
              <span className="activity-icon">
                <History size={15} />
              </span>
              <div>
                <strong>{item.title}</strong>
                <span>{item.detail}</span>
              </div>
              <span className="activity-amount">
                {item.amount ? (
                  <ConfidentialValue value={item.amount} revealed={revealed} suffix="" decimals={2} />
                ) : (
                  <span className="mono">{shortAddress(item.txHash, 5, 4)}</span>
                )}
              </span>
              <time className="mono">{formatDateTime(item.timestamp)} UTC</time>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
