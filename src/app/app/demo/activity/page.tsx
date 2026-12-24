"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import {
  ArrowDownLeft,
  ArrowUpRight,
  Check,
  Copy,
  Download,
  ExternalLink,
  History,
  Search,
} from "lucide-react";
import { useApp } from "@/lib/app-context";
import { cn, formatDateTime, formatNumber, shortAddress } from "@/lib/format";
import { ConfidentialValue } from "@/components/app/primitives";

const FILTERS = [
  "all",
  "stream.created",
  "withdrawal.completed",
  "stream.paused",
  "stream.resumed",
  "stream.transferred",
  "stream.cancelled",
  "token.wrapped",
  "token.unwrapped",
] as const;

export default function ActivityPage() {
  const { activity, privacyMode, balanceRevealed, notify } = useApp();
  const [filter, setFilter] = useState<(typeof FILTERS)[number]>("all");
  const [query, setQuery] = useState("");
  const [expanded, setExpanded] = useState<string | null>(null);
  const revealed = !privacyMode && balanceRevealed;

  const filtered = useMemo(() => {
    const term = query.trim().toLowerCase();
    return activity.filter((item) => {
      if (filter !== "all" && item.type !== filter) return false;
      if (!term) return true;
      return [item.title, item.detail, item.txHash, item.streamId]
        .filter(Boolean)
        .some((value) => String(value).toLowerCase().includes(term));
    });
  }, [activity, filter, query]);

  const exportCsv = () => {
    const header = ["id", "type", "title", "detail", "timestamp", "txHash"];
    const rows = activity.map((item) => [
      item.id,
      item.type,
      item.title,
      item.detail,
      item.timestamp,
      item.txHash,
    ]);
    const csv = [header, ...rows]
      .map((row) => row.map((cell) => `"${String(cell).replaceAll('"', '""')}"`).join(","))
      .join("\n");
    const blob = new Blob([csv], { type: "text/csv" });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = "underflow-activity.csv";
    anchor.click();
    URL.revokeObjectURL(url);
    notify({ title: "Activity exported", body: "CSV includes public activity metadata only.", tone: "success" });
  };

  return (
    <div className="activity-page">
      <div className="page-heading-row">
        <div>
          <p className="micro-label">Personal activity</p>
          <h1>Every action leaves a record.</h1>
          <p className="page-subtitle">
            Verifiable transactions and application records for the connected wallet.
          </p>
        </div>
        <div className="page-heading-actions">
          <button type="button" className="btn btn-dark-outline btn-sm" onClick={exportCsv}>
            <Download size={14} />
            Export CSV
          </button>
        </div>
      </div>

      <div className="activity-summary-row">
        <div>
          <span className="micro-label">Recorded events</span>
          <strong>{activity.length}</strong>
        </div>
        <div>
          <span className="micro-label">Streams touched</span>
          <strong>{new Set(activity.map((item) => item.streamId).filter(Boolean)).size}</strong>
        </div>
        <div>
          <span className="micro-label">Latest action</span>
          <strong>{formatDateTime(activity[0]?.timestamp ?? new Date().toISOString())} UTC</strong>
        </div>
        <div className="activity-summary-note">
          <History size={15} />
          Public metadata only · confidential payloads are never logged here
        </div>
      </div>

      <div className="activity-workspace sculpted-panel no-notch">
        <div className="activity-toolbar">
          <label className="streams-search activity-search">
            <Search size={16} />
            <input
              type="search"
              placeholder="Search transaction, stream or action"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
            />
          </label>
          <div className="activity-filters">
            {FILTERS.slice(0, 6).map((item) => (
              <button
                key={item}
                type="button"
                className={cn("activity-filter", filter === item && "is-active")}
                onClick={() => setFilter(item)}
              >
                {item === "all" ? "All" : item.split(".")[0] === "stream" ? item.split(".")[1] : item.split(".")[0]}
              </button>
            ))}
          </div>
        </div>

        <div className="activity-timeline-list">
          {filtered.length === 0 && (
            <div className="app-empty-state">
              <span className="app-empty-icon"><History size={21} /></span>
              <h3>No activity matches this view.</h3>
              <p>Clear the search or choose another activity type.</p>
            </div>
          )}
          {filtered.map((item) => {
            const isOpen = expanded === item.id;
            return (
              <article key={item.id} className={cn("activity-item", isOpen && "is-open")}>
                <button
                  type="button"
                  className="activity-item-summary"
                  onClick={() => setExpanded(isOpen ? null : item.id)}
                  aria-expanded={isOpen}
                >
                  <span className={cn("activity-type-icon", item.type.startsWith("withdrawal") && "is-withdrawal")}>
                    {item.type === "withdrawal.completed" ? <ArrowDownLeft size={16} /> : <ArrowUpRight size={16} />}
                  </span>
                  <div className="activity-item-copy">
                    <strong>{item.title}</strong>
                    <span>{item.detail}</span>
                  </div>
                  <span className="activity-item-amount">
                    {item.amount ? (
                      <ConfidentialValue value={item.amount} revealed={revealed} suffix="" />
                    ) : (
                      <span className="mono">{shortAddress(item.txHash, 5, 4)}</span>
                    )}
                  </span>
                  <time className="mono">{formatDateTime(item.timestamp)} UTC</time>
                  <span className="activity-chevron">{isOpen ? "−" : "+"}</span>
                </button>
                {isOpen && (
                  <div className="activity-item-detail">
                    <div>
                      <span>Transaction hash</span>
                      <strong className="mono">{item.txHash}</strong>
                    </div>
                    <div>
                      <span>Event type</span>
                      <strong className="mono">{item.type}</strong>
                    </div>
                    <div>
                      <span>Timestamp</span>
                      <strong>{formatDateTime(item.timestamp)} UTC</strong>
                    </div>
                    {item.streamId && (
                      <div>
                        <span>Related stream</span>
                        <Link href={`/app/demo/streams/${item.streamId}`} className="text-link text-link-dark">
                          #{item.streamId}
                          <ArrowUpRight size={13} />
                        </Link>
                      </div>
                    )}
                    <div className="activity-detail-actions">
                      <button
                        type="button"
                        className="btn btn-secondary btn-sm"
                        onClick={async () => {
                          await navigator.clipboard.writeText(item.txHash);
                          notify({ title: "Transaction hash copied", tone: "success" });
                        }}
                      >
                        <Copy size={14} />
                        Copy hash
                      </button>
                      <a
                        href={`https://testnet.bscscan.com/tx/${item.txHash}`}
                        target="_blank"
                        rel="noreferrer"
                        className="btn btn-primary btn-sm"
                      >
                        View on BscScan
                        <ExternalLink size={14} />
                      </a>
                    </div>
                  </div>
                )}
              </article>
            );
          })}
        </div>
      </div>
    </div>
  );
}
