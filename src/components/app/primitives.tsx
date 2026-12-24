"use client";

import type { ReactNode } from "react";
import {
  ArrowDownLeft,
  ArrowUpRight,
  Check,
  Clock,
  LockKeyhole,
  Pause,
  ShieldAlert,
  Sparkles,
  X,
} from "lucide-react";
import { FlowLinesSvg } from "@/components/ui/FlowLinesSvg";
import { cn, formatDateTime, formatNumber } from "@/lib/format";
import type { StreamStatus } from "@/lib/data";

export function StatusBadge({ status }: { status: StreamStatus | "reconciled" | "pending" | "restricted" | "unmatched" }) {
  const map: Record<string, { label: string; tone: string; icon: ReactNode }> = {
    active: { label: "Active", tone: "lime", icon: <Sparkles size={12} /> },
    paused: { label: "Paused", tone: "amber", icon: <Pause size={12} /> },
    scheduled: { label: "Scheduled", tone: "neutral", icon: <Clock size={12} /> },
    completed: { label: "Completed", tone: "neutral", icon: <Check size={12} /> },
    cancelled: { label: "Cancelled", tone: "muted", icon: <X size={12} /> },
    reconciled: { label: "Reconciled", tone: "lime", icon: <Check size={12} /> },
    pending: { label: "Indexing", tone: "amber", icon: <Clock size={12} /> },
    restricted: { label: "Restricted", tone: "muted", icon: <LockKeyhole size={12} /> },
    unmatched: { label: "Unmatched", tone: "danger", icon: <ShieldAlert size={12} /> },
  };
  const item = map[status] ?? map.active;
  return (
    <span className={`app-status app-status-${item.tone}`}>
      {item.icon}
      {item.label}
    </span>
  );
}

export function DirectionLabel({
  direction,
  compact = false,
}: {
  direction: "incoming" | "outgoing";
  compact?: boolean;
}) {
  const incoming = direction === "incoming";
  return (
    <span className={cn("direction-label", incoming ? "is-incoming" : "is-outgoing")}>
      {incoming ? <ArrowDownLeft size={13} /> : <ArrowUpRight size={13} />}
      {!compact && (incoming ? "Incoming" : "Outgoing")}
    </span>
  );
}

export function ConfidentialValue({
  value,
  revealed,
  suffix = "cUSDC",
  decimals = 2,
  className,
}: {
  value: number;
  revealed: boolean;
  suffix?: string;
  decimals?: number;
  className?: string;
}) {
  if (!revealed) {
    return (
      <span className={cn("confidential-value is-masked mono", className)} aria-label="Concealed financial amount">
        ••••••••
        {suffix && <small> {suffix}</small>}
      </span>
    );
  }
  return (
    <span className={cn("confidential-value", className)}>
      {formatNumber(value, decimals)}
      {suffix && <small> {suffix}</small>}
    </span>
  );
}

export function StreamFlowViz({
  status,
  progress,
  compact = false,
  fromLabel,
  toLabel,
}: {
  status: StreamStatus;
  progress: number;
  compact?: boolean;
  fromLabel?: string;
  toLabel?: string;
}) {
  const statusClass = `flow-status-${status}`;
  return (
    <div className={cn("stream-flow-viz", statusClass, compact && "is-compact")}>
      {fromLabel && <span className="stream-flow-label">{fromLabel}</span>}
      <div className="stream-flow-canvas" aria-hidden="true">
        <div className="stream-flow-base" />
        <div className="stream-flow-progress" style={{ width: `${Math.max(3, progress * 100)}%` }} />
        {status === "active" && (
          <div className="stream-flow-particles">
            {Array.from({ length: 5 }).map((_, index) => (
              <span key={index} style={{ animationDelay: `${index * -0.72}s` }} />
            ))}
          </div>
        )}
        <span className="stream-flow-marker" style={{ left: `${Math.min(100, Math.max(0, progress * 100))}%` }}>
          <i />
        </span>
      </div>
      {toLabel && <span className="stream-flow-label">{toLabel}</span>}
    </div>
  );
}

export function EarningsLines({ active = true, className }: { active?: boolean; className?: string }) {
  const paths = [
    "M0 104C76 104 98 88 150 80S246 70 300 42S384 22 440 8",
    "M0 116C80 116 104 102 158 94S252 84 308 58S390 38 440 26",
    "M0 128C84 128 110 114 166 108S258 98 314 74S394 54 440 44",
    "M0 140C90 140 118 128 174 122S266 112 320 90S400 72 440 62",
    "M0 152C96 152 126 142 182 136S274 128 328 108S406 90 440 82",
  ];
  return (
    <svg className={cn("earnings-lines", className)} viewBox="0 0 440 165" preserveAspectRatio="none" aria-hidden="true">
      {paths.map((path, index) => (
        <g key={path}>
          <path d={path} fill="none" stroke="#c1ff00" strokeWidth={index === 2 ? 1.15 : 0.75} opacity={0.2 + index * 0.065} />
          {active && (
            <path
              className="earnings-line-runner"
              d={path}
              fill="none"
              stroke="#d7ff60"
              strokeWidth="1.2"
              strokeLinecap="round"
              pathLength="100"
              style={{ animationDelay: `${index * -1.1}s` }}
            />
          )}
        </g>
      ))}
    </svg>
  );
}

export function EventTimestamp({ timestamp }: { timestamp: string }) {
  return <span className="event-timestamp mono">{formatDateTime(timestamp)} UTC</span>;
}

export function SectionHeader({
  eyebrow,
  title,
  description,
  action,
}: {
  eyebrow?: string;
  title: string;
  description?: string;
  action?: ReactNode;
}) {
  return (
    <div className="app-section-header">
      <div>
        {eyebrow && <p className="micro-label">{eyebrow}</p>}
        <h2>{title}</h2>
        {description && <p>{description}</p>}
      </div>
      {action && <div className="app-section-action">{action}</div>}
    </div>
  );
}

export function ProgressBar({ value, tone = "lime" }: { value: number; tone?: "lime" | "amber" }) {
  return (
    <div className={cn("app-progress", tone === "amber" && "is-amber")}>
      <span style={{ width: `${Math.min(100, Math.max(0, value * 100))}%` }} />
    </div>
  );
}

export function EmptyState({
  title,
  description,
  action,
  icon,
}: {
  title: string;
  description: string;
  action?: ReactNode;
  icon?: ReactNode;
}) {
  return (
    <div className="app-empty-state">
      <span className="app-empty-icon">{icon ?? <LockKeyhole size={22} />}</span>
      <h3>{title}</h3>
      <p>{description}</p>
      {action}
    </div>
  );
}

export function FlowHeaderDecoration() {
  return <FlowLinesSvg className="app-card-flow-lines" lines={4} />;
}
