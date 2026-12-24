"use client";

import { useState } from "react";
import {
  BadgeCheck,
  CircleDot,
  Database,
  LockKeyhole,
  RefreshCw,
  ShieldCheck,
  ShieldOff,
} from "lucide-react";
import { cn, formatCurrency, shortAddress } from "@/lib/format";

type Perspective = "public" | "employee" | "finance" | "auditor";

const PERSPECTIVES: Array<{ id: Perspective; label: string }> = [
  { id: "public", label: "Public" },
  { id: "employee", label: "Employee" },
  { id: "finance", label: "Finance" },
  { id: "auditor", label: "Auditor" },
];

const TRANSACTIONS = [
  {
    id: "pay-001",
    date: "Dec 18",
    stream: "#0012",
    recipient: "0x7A3F…91C2",
    amount: 6250,
    hash: "0x2a6f…4f6a",
    own: true,
  },
  {
    id: "pay-002",
    date: "Dec 18",
    stream: "#0015",
    recipient: "0x91C2…C192",
    amount: 4800,
    hash: "0x7c1e…8c1e",
    own: false,
  },
  {
    id: "pay-003",
    date: "Dec 17",
    stream: "#0018",
    recipient: "0x37D8…D820",
    amount: 3200,
    hash: "0x5b8e…5b8e",
    own: false,
  },
];

const PERSPECTIVE_COPY: Record<Perspective, string> = {
  public: "Amounts concealed. The transaction remains verifiable.",
  employee: "Own authorized earnings visible. Other payments stay private.",
  finance: "Authorized settled payments visible. Coverage is explicit.",
  auditor: "Only records included in the active grant are returned.",
};

export function InsightsPreview() {
  const [perspective, setPerspective] = useState<Perspective>("public");
  const [auditorGranted, setAuditorGranted] = useState(false);

  const auditorBlocked = perspective === "auditor" && !auditorGranted;

  const canSee = (transaction: (typeof TRANSACTIONS)[number]) => {
    if (perspective === "finance") return true;
    if (perspective === "employee") return transaction.own;
    if (perspective === "public") return false;
    return auditorGranted && transaction.id === "pay-001";
  };

  const visibleTransactions = auditorBlocked
    ? []
    : perspective === "auditor"
      ? TRANSACTIONS.filter((transaction) => transaction.id === "pay-001")
      : TRANSACTIONS;

  return (
    <section className="landing-section insights-preview-section" id="insights">
      <div className="container">
        <div className="section-heading-row reveal">
          <div>
            <p className="eyebrow">UNDERFLOW Insights</p>
            <h2 className="section-title">
              If everything is encrypted,
              <br />
              how does finance work?
            </h2>
          </div>
          <p className="section-copy">
            Finance teams still need to reconcile payments. Auditors still need
            evidence. UNDERFLOW gives authorized people access to the records they
            need through Zama and Goldsky.
          </p>
        </div>

        <div className="insights-preview-panel reveal">
          <div className="insights-preview-top">
            <div className="insights-preview-workspace">
              <span className="workspace-avatar">A</span>
              <div>
                <strong>Acme Studio</strong>
                <span>Finance workspace · BNB Smart Chain testnet</span>
              </div>
            </div>
            <div className="pipeline-chip">
              <span className="dot dot-lime dot-pulse" />
              Goldsky synchronized
              <span className="pipeline-block">block 68,421,904</span>
              <RefreshCw size={13} />
            </div>
          </div>

          <div className="insights-preview-toolbar">
            <div className="perspective-switch" role="tablist" aria-label="Insights perspectives">
              {PERSPECTIVES.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  role="tab"
                  aria-selected={perspective === item.id}
                  className={cn("perspective-tab", perspective === item.id && "is-active")}
                  onClick={() => setPerspective(item.id)}
                >
                  {item.label}
                </button>
              ))}
            </div>
            {perspective === "auditor" && (
              <button
                type="button"
                className={cn("btn btn-sm", auditorGranted ? "btn-dark-outline" : "btn-primary")}
                onClick={() => setAuditorGranted((value) => !value)}
              >
                {auditorGranted ? <ShieldOff size={15} /> : <ShieldCheck size={15} />}
                {auditorGranted ? "Revoke access" : "Grant access"}
              </button>
            )}
          </div>

          <div className="insights-table-wrap">
            <table className="insights-table">
              <thead>
                <tr>
                  <th>Date</th>
                  <th>Stream</th>
                  <th>Recipient</th>
                  <th className="align-right">Amount</th>
                  <th>Status</th>
                  <th>Transaction</th>
                </tr>
              </thead>
              <tbody key={`${perspective}-${auditorGranted}`}>
                {visibleTransactions.map((transaction, index) => {
                  const visible = canSee(transaction);
                  return (
                    <tr
                      key={transaction.id}
                      className="ledger-row-animate"
                      style={{ animationDelay: `${index * 65}ms` }}
                    >
                      <td className="mono">{transaction.date}</td>
                      <td>
                        <span className="stream-link">{transaction.stream}</span>
                      </td>
                      <td className="mono">{transaction.recipient}</td>
                      <td className="align-right">
                        {visible ? (
                          <strong className="amount-visible">
                            {formatCurrency(transaction.amount)}
                          </strong>
                        ) : (
                          <span className="amount-masked">••••••••</span>
                        )}
                      </td>
                      <td>
                        {visible ? (
                          <span className="status-pill status-reconciled">
                            <BadgeCheck size={13} />
                            Reconciled
                          </span>
                        ) : (
                          <span className="status-pill status-restricted">
                            <LockKeyhole size={12} />
                            Restricted
                          </span>
                        )}
                      </td>
                      <td className="mono table-hash">{transaction.hash}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>

            {auditorBlocked && (
              <div className="insights-blocked-state ledger-row-animate" role="status">
                <span className="empty-icon">
                  <LockKeyhole size={20} />
                </span>
                <div>
                  <strong>Financial records are private.</strong>
                  <p>
                    This wallet does not have permission to inspect these payments.
                    Unauthorized rows are not returned to the browser.
                  </p>
                </div>
              </div>
            )}
          </div>

          <div className="insights-preview-caption">
            <div>
              <CircleDot size={15} />
              <span>{PERSPECTIVE_COPY[perspective]}</span>
            </div>
            <div className="insights-preview-note">
              <Database size={14} />
              Same transaction. Different visibility.
            </div>
          </div>

          <div className="insights-pipeline-strip">
            <div>
              <span className="pipeline-dot" />
              <span>Zama delegation</span>
              <small>{shortAddress("0xD9A3E7C1B5F2846A0D3E9C2B6F8A4D1C7E5B9032")}</small>
            </div>
            <span className="pipeline-chevron">→</span>
            <div>
              <span className="pipeline-dot" />
              <span>Goldsky Turbo Pipelines</span>
              <small>zama.decrypted_transfers</small>
            </div>
            <span className="pipeline-chevron">→</span>
            <div>
              <span className="pipeline-dot" />
              <span>PostgreSQL</span>
              <small>restricted records + reconciliation</small>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
