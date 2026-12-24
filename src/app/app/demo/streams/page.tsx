"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense, useEffect, useMemo, useState } from "react";
import {
  ArrowDownLeft,
  ArrowUpRight,
  Filter,
  Grid2X2,
  List,
  LockKeyhole,
  Plus,
  Search,
  SlidersHorizontal,
  X,
} from "lucide-react";
import { useApp } from "@/lib/app-context";
import { useNow } from "@/lib/use-now";
import {
  directionForWallet,
  getStreamMetrics,
  getStreamProgress,
  streamForWallet,
  type Stream,
} from "@/lib/data";
import { cn, formatDate, formatNumber, shortAddress } from "@/lib/format";
import {
  ConfidentialValue,
  DirectionLabel,
  EmptyState,
  ProgressBar,
  StatusBadge,
} from "@/components/app/primitives";

type TabId = "all" | "incoming" | "outgoing" | "scheduled" | "completed";
type StatusFilter = "all" | "active" | "paused" | "cancelled" | "completed" | "transferred";
type SortId = "newest" | "oldest" | "ending" | "updated" | "amount-high" | "amount-low";

const TABS: Array<{ id: TabId; label: string }> = [
  { id: "all", label: "All streams" },
  { id: "incoming", label: "Incoming" },
  { id: "outgoing", label: "Outgoing" },
  { id: "scheduled", label: "Scheduled" },
  { id: "completed", label: "Completed" },
];

const STATUS_FILTERS: Array<{ id: StatusFilter; label: string }> = [
  { id: "all", label: "All statuses" },
  { id: "active", label: "Active" },
  { id: "paused", label: "Paused" },
  { id: "completed", label: "Completed" },
  { id: "cancelled", label: "Cancelled" },
  { id: "transferred", label: "Transferable" },
];

const SORTS: Array<{ id: SortId; label: string }> = [
  { id: "newest", label: "Newest first" },
  { id: "oldest", label: "Oldest first" },
  { id: "ending", label: "Ending soon" },
  { id: "updated", label: "Recently updated" },
  { id: "amount-high", label: "Highest decrypted amount" },
  { id: "amount-low", label: "Lowest decrypted amount" },
];

function StreamsDirectory() {
  const searchParams = useSearchParams();
  const initialTab = (searchParams.get("tab") as TabId) || "all";
  const { role, streams, privacyMode, balanceRevealed } = useApp();
  const now = useNow(true, 1000);
  const [tab, setTab] = useState<TabId>(
    TABS.some((item) => item.id === initialTab) ? initialTab : "all",
  );
  const [status, setStatus] = useState<StatusFilter>("all");
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState<SortId>("newest");
  const [view, setView] = useState<"table" | "card">("table");
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [tokenFilter, setTokenFilter] = useState("all");
  const [directionFilter, setDirectionFilter] = useState("all");
  const revealed = !privacyMode && balanceRevealed;

  useEffect(() => {
    const media = window.matchMedia("(max-width: 640px)");
    const syncView = () => {
      if (media.matches) setView("card");
    };
    syncView();
    media.addEventListener("change", syncView);
    return () => media.removeEventListener("change", syncView);
  }, []);

  const walletStreams = useMemo(
    () => streams.filter((stream) => streamForWallet(stream, role)),
    [role, streams],
  );

  const filtered = useMemo(() => {
    const term = query.trim().toLowerCase();
    let items = walletStreams.map((stream) => ({
      stream,
      direction: directionForWallet(stream, role),
      progress: getStreamProgress(stream, new Date(now)),
      metrics: getStreamMetrics(stream, new Date(now)),
    }));

    if (tab === "incoming") items = items.filter((item) => item.direction === "incoming");
    if (tab === "outgoing") items = items.filter((item) => item.direction === "outgoing");
    if (tab === "scheduled") items = items.filter((item) => item.stream.status === "scheduled");
    if (tab === "completed") items = items.filter((item) => item.stream.status === "completed");

    if (status !== "all") {
      if (status === "transferred") {
        items = items.filter((item) => item.stream.transferable);
      } else {
        items = items.filter((item) => item.stream.status === status);
      }
    }
    if (tokenFilter !== "all") items = items.filter((item) => item.stream.token === tokenFilter);
    if (directionFilter !== "all") {
      items = items.filter((item) => item.direction === directionFilter);
    }
    if (term) {
      items = items.filter((item) =>
        [
          item.stream.id,
          item.stream.nftId,
          item.stream.label,
          item.stream.senderName,
          item.stream.recipientName,
          item.stream.senderAddress,
          item.stream.recipientAddress,
          item.stream.txHash,
        ]
          .filter(Boolean)
          .some((value) => String(value).toLowerCase().includes(term)),
      );
    }

    items.sort((a, b) => {
      if (sort === "newest") return new Date(b.stream.createdAt).getTime() - new Date(a.stream.createdAt).getTime();
      if (sort === "oldest") return new Date(a.stream.createdAt).getTime() - new Date(b.stream.createdAt).getTime();
      if (sort === "ending") return new Date(a.stream.end).getTime() - new Date(b.stream.end).getTime();
      if (sort === "updated") {
        const aTime = Math.max(...a.stream.events.map((event) => new Date(event.timestamp).getTime()));
        const bTime = Math.max(...b.stream.events.map((event) => new Date(event.timestamp).getTime()));
        return bTime - aTime;
      }
      if (sort === "amount-high") return b.stream.allocation - a.stream.allocation;
      return a.stream.allocation - b.stream.allocation;
    });

    return items;
  }, [directionFilter, now, query, role, sort, status, tab, tokenFilter, walletStreams]);

  const activeFilterCount =
    Number(status !== "all") +
    Number(tokenFilter !== "all") +
    Number(directionFilter !== "all");

  const clearFilters = () => {
    setStatus("all");
    setTokenFilter("all");
    setDirectionFilter("all");
    setQuery("");
  };

  const summary = {
    total: walletStreams.length,
    active: walletStreams.filter((stream) => stream.status === "active").length,
    incoming: walletStreams.filter((stream) => directionForWallet(stream, role) === "incoming").length,
    outgoing: walletStreams.filter((stream) => directionForWallet(stream, role) === "outgoing").length,
  };

  return (
    <div className="streams-page">
      <div className="page-heading-row">
        <div>
          <p className="micro-label">UNDERFLOW Streams</p>
          <h1>Your confidential agreements.</h1>
          <p className="page-subtitle">
            Every stream is public metadata with a private financial agreement.
          </p>
        </div>
        <div className="page-heading-actions">
          <Link href="/app/demo/streams/new" className="btn btn-primary">
            <Plus size={16} />
            Create stream
          </Link>
        </div>
      </div>

      <div className="streams-overview-strip">
        <div>
          <span className="micro-label">Visible agreements</span>
          <strong>{summary.total}</strong>
        </div>
        <div>
          <span className="micro-label">Active</span>
          <strong>{summary.active}</strong>
        </div>
        <div>
          <span className="micro-label">Incoming</span>
          <strong>{summary.incoming}</strong>
        </div>
        <div>
          <span className="micro-label">Outgoing</span>
          <strong>{summary.outgoing}</strong>
        </div>
        <div className="streams-overview-note">
          <LockKeyhole size={15} />
          <span>Financial values are hidden until authorized decryption.</span>
        </div>
      </div>

      <div className="streams-workspace sculpted-panel no-notch">
        <div className="streams-workspace-top">
          <div className="streams-tabs" role="tablist" aria-label="Stream categories">
            {TABS.map((item) => (
              <button
                key={item.id}
                type="button"
                role="tab"
                aria-selected={tab === item.id}
                className={cn("streams-tab", tab === item.id && "is-active")}
                onClick={() => setTab(item.id)}
              >
                <span className="tab-label-full">{item.label}</span>
                <span className="tab-label-short">{item.id === "all" ? "All" : item.label}</span>
                {item.id === "all" && <span className="streams-tab-count">{walletStreams.length}</span>}
              </button>
            ))}
          </div>
          <div className="streams-view-toggle" role="group" aria-label="Stream display mode">
            <button
              type="button"
              className={cn(view === "table" && "is-active")}
              onClick={() => setView("table")}
              aria-label="Table view"
            >
              <List size={16} />
            </button>
            <button
              type="button"
              className={cn(view === "card" && "is-active")}
              onClick={() => setView("card")}
              aria-label="Card view"
            >
              <Grid2X2 size={15} />
            </button>
          </div>
        </div>

        <div className="streams-toolbar">
          <label className="streams-search">
            <Search size={16} />
            <input
              type="search"
              placeholder="Search stream ID, NFT, wallet, transaction or label"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
            />
          </label>
          <div className="streams-toolbar-actions">
            <button
              type="button"
              className={cn("filter-trigger", activeFilterCount > 0 && "has-filters")}
              onClick={() => setFiltersOpen((value) => !value)}
              aria-expanded={filtersOpen}
            >
              <Filter size={15} />
              Filters
              {activeFilterCount > 0 && <span>{activeFilterCount}</span>}
            </button>
            <label className="sort-select">
              <SlidersHorizontal size={14} />
              <select value={sort} onChange={(event) => setSort(event.target.value as SortId)} aria-label="Sort streams">
                {SORTS.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.label}
                  </option>
                ))}
              </select>
            </label>
          </div>
        </div>

        {filtersOpen && (
          <div className="streams-filter-panel">
            <label>
              <span>Status</span>
              <select value={status} onChange={(event) => setStatus(event.target.value as StatusFilter)}>
                {STATUS_FILTERS.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.label}
                  </option>
                ))}
              </select>
            </label>
            <label>
              <span>Direction</span>
              <select value={directionFilter} onChange={(event) => setDirectionFilter(event.target.value)}>
                <option value="all">Any direction</option>
                <option value="incoming">Incoming</option>
                <option value="outgoing">Outgoing</option>
              </select>
            </label>
            <label>
              <span>Token</span>
              <select value={tokenFilter} onChange={(event) => setTokenFilter(event.target.value)}>
                <option value="all">All tokens</option>
                <option value="cUSDC">cUSDC</option>
              </select>
            </label>
            {activeFilterCount > 0 && (
              <button type="button" className="clear-filters" onClick={clearFilters}>
                <X size={14} />
                Clear
              </button>
            )}
          </div>
        )}

        {filtered.length === 0 ? (
          <EmptyState
            title="No streams match these filters."
            description="Try a broader search or clear the active filters. Your first stream starts here."
            action={
              <div className="empty-actions">
                <button type="button" className="btn btn-secondary btn-sm" onClick={clearFilters}>
                  Clear filters
                </button>
                <Link href="/app/demo/streams/new" className="btn btn-primary btn-sm">
                  <Plus size={14} />
                  Create stream
                </Link>
              </div>
            }
          />
        ) : view === "table" ? (
          <div className="app-table-wrap streams-table-wrap">
            <table className="app-table streams-table">
              <thead>
                <tr>
                  <th>Stream</th>
                  <th>Counterparty</th>
                  <th>Direction</th>
                  <th>Schedule</th>
                  <th>Progress</th>
                  <th className="align-right">Withdrawable</th>
                  <th>Status</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {filtered.map(({ stream, direction, progress, metrics }) => (
                  <tr key={stream.id}>
                    <td>
                      <Link href={`/app/demo/streams/${stream.id}`} className="table-stream-link">
                        <span className="stream-number mono">#{stream.id}</span>
                        <span>{stream.label ?? "Confidential stream"}</span>
                        <small className="mono">NFT #{stream.nftId}</small>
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
                      <DirectionLabel direction={direction} />
                    </td>
                    <td>
                      <span className="table-date">
                        {formatDate(stream.start)}
                        <small>{formatDate(stream.end)}</small>
                      </span>
                    </td>
                    <td>
                      <div className="table-progress">
                        <ProgressBar value={progress} tone={stream.status === "paused" ? "amber" : "lime"} />
                        <span>{Math.round(progress * 100)}%</span>
                      </div>
                    </td>
                    <td className="align-right">
                      <ConfidentialValue value={metrics.withdrawable} revealed={revealed} suffix="" />
                    </td>
                    <td>
                      <StatusBadge status={stream.status} />
                    </td>
                    <td>
                      <Link href={`/app/demo/streams/${stream.id}`} className="table-row-arrow" aria-label={`Open stream ${stream.id}`}>
                        <ArrowUpRight size={15} />
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="stream-cards-grid">
            {filtered.map(({ stream, direction, progress, metrics }) => (
              <Link
                key={stream.id}
                href={`/app/demo/streams/${stream.id}`}
                className="stream-card"
              >
                <div className="stream-card-top">
                  <span className="stream-number mono">#{stream.id}</span>
                  <StatusBadge status={stream.status} />
                </div>
                <div className="stream-card-title-row">
                  <div>
                    <h3>{direction === "incoming" ? stream.senderName : stream.recipientName}</h3>
                    <span className="mono">
                      {shortAddress(
                        direction === "incoming" ? stream.senderAddress : stream.recipientAddress,
                      )}
                    </span>
                  </div>
                  <DirectionLabel direction={direction} compact />
                </div>
                <div className="stream-card-amount">
                  <span>Withdrawable</span>
                  <ConfidentialValue value={metrics.withdrawable} revealed={revealed} suffix="cUSDC" />
                </div>
                <ProgressBar value={progress} tone={stream.status === "paused" ? "amber" : "lime"} />
                <div className="stream-card-foot">
                  <span>{formatDate(stream.start)}</span>
                  <span>{Math.round(progress * 100)}%</span>
                  <span>{formatDate(stream.end)}</span>
                </div>
              </Link>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

export default function StreamsPage() {
  return (
    <Suspense fallback={<div className="app-loading-block">Loading streams…</div>}>
      <StreamsDirectory />
    </Suspense>
  );
}
