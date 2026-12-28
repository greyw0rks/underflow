"use client";

import { useState } from "react";
import {
  BadgeCheck,
  Eye,
  EyeOff,
  LockKeyhole,
  ShieldCheck,
  ShieldOff,
} from "lucide-react";
import { SculptedPanel } from "@/components/ui/SculptedPanel";
import { cn } from "@/lib/format";

type Perspective = "public" | "employee" | "finance" | "auditor";

const ROLES: Array<{ id: Perspective; label: string }> = [
  { id: "public", label: "Public" },
  { id: "employee", label: "Employee" },
  { id: "finance", label: "Finance" },
  { id: "auditor", label: "Auditor" },
];

const RECORDS = [
  {
    id: "pay-001",
    sender: "Acme Studio",
    recipient: "Contributor 01",
    address: "0x7A3F…91C2",
    amount: 6000,
    status: "Reconciled",
    own: true,
  },
  {
    id: "pay-002",
    sender: "Acme Studio",
    recipient: "Contributor 02",
    address: "0x91C2…C192",
    amount: 4800,
    status: "Reconciled",
    own: false,
  },
  {
    id: "pay-003",
    sender: "Acme Studio",
    recipient: "Contributor 03",
    address: "0x37D8…D820",
    amount: 3200,
    status: "Reconciled",
    own: false,
  },
];

const ROLE_COPY: Record<Perspective, { title: string; body: string }> = {
  public: {
    title: "Public observer",
    body: "Wallet addresses and timing are visible onchain. Financial amounts remain encrypted.",
  },
  employee: {
    title: "Employee",
    body: "Authorized to decrypt their own agreement. Every other compensation amount stays private.",
  },
  finance: {
    title: "Finance",
    body: "Reconciles payments covered by the organization's delegation. Restricted rows are excluded, never treated as zero.",
  },
  auditor: {
    title: "External auditor",
    body: "Can inspect only records explicitly included in an active UNDERFLOW grant.",
  },
};

function formatDollar(value: number) {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: 2,
  }).format(value);
}

export function PrivacyExperiment() {
  const [role, setRole] = useState<Perspective>("public");
  const [auditorGranted, setAuditorGranted] = useState(false);

  const canSeeAmount = (record: (typeof RECORDS)[number]) => {
    if (role === "finance" || role === "public") return role === "finance";
    if (role === "employee") return record.own;
    return auditorGranted && record.id === "pay-001";
  };

  const auditorBlocked = role === "auditor" && !auditorGranted;

  const visibleRows = auditorBlocked
    ? []
    : role === "auditor"
      ? RECORDS.filter((record) => record.id === "pay-001")
      : RECORDS;

  return (
    <section className="landing-section privacy-section" id="privacy">
      <div className="container">
        <div className="section-heading-row reveal">
          <div>
            <p className="eyebrow">Interactive privacy model</p>
            <h2 className="section-title">Who can see what?</h2>
          </div>
          <p className="section-copy">
            The same payment agreement looks different depending on who is asking.
            Switch perspectives and watch what the application returns.
          </p>
        </div>

        <SculptedPanel
          className="privacy-sculpted-panel reveal"
          notchWidth={560}
          tabs={
            <div className="role-tabs" role="tablist" aria-label="Privacy perspectives">
              {ROLES.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  role="tab"
                  aria-selected={role === item.id}
                  className={cn("role-tab", role === item.id && "is-active")}
                  onClick={() => setRole(item.id)}
                >
                  {item.label}
                </button>
              ))}
            </div>
          }
        >
          <div className="privacy-panel-grid">
            <div className="privacy-ledger">
              <div className="privacy-ledger-head">
                <div>
                  <p className="micro-label">Illustrative payroll · December 2026</p>
                  <h3 className="card-title">Confidential payment ledger</h3>
                </div>
                <span className="pill pill-neutral">
                  <span className="dot dot-muted" />
                  Simulated
                </span>
              </div>

              <div className="ledger-table-wrap" tabIndex={0} role="region" aria-label="Transfer ledger">
                <table className="ledger-table">
                  <thead>
                    <tr>
                      <th>Sender</th>
                      <th>Recipient</th>
                      <th className="align-right">Amount</th>
                      <th>Status</th>
                    </tr>
                  </thead>
                  <tbody key={`${role}-${auditorGranted}`}>
                    {visibleRows.map((record, index) => {
                      const visible = canSeeAmount(record);
                      return (
                        <tr
                          key={record.id}
                          className="ledger-row-animate"
                          style={{ animationDelay: `${index * 55}ms` }}
                        >
                          <td>
                            <span className="sender-mark">A</span>
                            {record.sender}
                          </td>
                          <td>
                            <span>{record.recipient}</span>
                            <span className="mono table-address">{record.address}</span>
                          </td>
                          <td className="align-right">
                            {visible ? (
                              <span className="amount-visible">{formatDollar(record.amount)}</span>
                            ) : (
                              <span className="amount-masked" aria-label="Amount concealed">
                                ••••••••
                              </span>
                            )}
                          </td>
                          <td>
                            {visible ? (
                              <span className="status-pill status-reconciled">
                                <BadgeCheck size={13} />
                                {record.status}
                              </span>
                            ) : (
                              <span className="status-pill status-restricted">
                                <LockKeyhole size={12} />
                                {role === "auditor" && !auditorGranted ? "Denied" : "Private"}
                              </span>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {auditorBlocked && (
                <div className="privacy-empty-state ledger-row-animate" role="status">
                  <span className="empty-icon">
                    <LockKeyhole size={20} />
                  </span>
                  <div>
                    <strong>Financial records are private.</strong>
                    <p>
                      This wallet has no active grant. No payment rows are returned
                      to the auditor&apos;s browser.
                    </p>
                  </div>
                </div>
              )}

              {role === "auditor" && auditorGranted && (
                <div className="scope-note ledger-row-animate">
                  <ShieldCheck size={16} />
                  Showing 1 authorized record. The other 2 payroll records were not returned.
                </div>
              )}

              <div className="privacy-ledger-foot">
                <span>
                  <Eye size={14} />
                  Public metadata: sender, recipient, dates, NFT ownership
                </span>
                <span>
                  <EyeOff size={14} />
                  Encrypted: amounts, rates, accrued balance
                </span>
              </div>
            </div>

            <aside className="privacy-explainer">
              <div className="privacy-explainer-icon">
                {role === "public" ? (
                  <Eye size={20} />
                ) : role === "auditor" && !auditorGranted ? (
                  <LockKeyhole size={20} />
                ) : (
                  <ShieldCheck size={20} />
                )}
              </div>
              <div aria-live="polite">
                <p className="eyebrow eyebrow-lime">Current perspective</p>
                <h3 className="privacy-role-title">
                  {role === "auditor" && auditorGranted
                    ? "Auditor · scoped access"
                    : ROLE_COPY[role].title}
                </h3>
                <p className="privacy-role-copy">
                  {role === "auditor" && auditorGranted
                    ? "ONLY the granted payment is returned. Unrelated compensation records remain inaccessible and do not appear in the response."
                    : ROLE_COPY[role].body}
                </p>
              </div>

              <div className="privacy-facts">
                <div>
                  <span>Visible metadata</span>
                  <strong>Sender · recipient · schedule</strong>
                </div>
                <div>
                  <span>Confidential by default</span>
                  <strong>Amounts · rates · balances</strong>
                </div>
                <div>
                  <span>Control layer</span>
                  <strong>Zama delegation + UNDERFLOW grants</strong>
                </div>
              </div>

              {role === "auditor" && (
                <button
                  type="button"
                  className={cn(
                    "btn",
                    auditorGranted ? "btn-dark-outline" : "btn-primary",
                    "btn-full",
                  )}
                  onClick={() => setAuditorGranted((value) => !value)}
                >
                  {auditorGranted ? (
                    <>
                      <ShieldOff size={16} />
                      Revoke demo access
                    </>
                  ) : (
                    <>
                      <ShieldCheck size={16} />
                      Grant demo access
                    </>
                  )}
                </button>
              )}

              <p className="fine-print">
                Interactive simulation using illustrative data. Revocation blocks future
                retrieval; it cannot erase information someone already copied.
              </p>
            </aside>
          </div>
        </SculptedPanel>
      </div>
    </section>
  );
}
