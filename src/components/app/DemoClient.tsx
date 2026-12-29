"use client";
import {DataMode} from "@/components/app/DataMode";

import Link from "next/link";
import { useState } from "react";
import {
  ArrowRight,
  ArrowUpRight,
  CircleDollarSign,
  Eye,
  EyeOff,
  FileCheck,
  KeyRound,
  LockKeyhole,
  ShieldCheck,
  ShieldOff,
  Sparkles,
  Wallet,
} from "lucide-react";
import { UnderflowLogo } from "@/components/brand/UnderflowLogo";
import { cn, formatCurrency, shortAddress } from "@/lib/format";

const SCENES = [
  {
    id: 0,
    number: "01",
    title: "What can the public see?",
    body: "Inspect a confidential stream onchain. Addresses, schedule, status and NFT ownership are public. The allocation is encrypted.",
    icon: Eye,
  },
  {
    id: 1,
    number: "02",
    title: "What can the employee see?",
    body: "The recipient authorizes decryption, watches earnings accrue continuously and withdraws what they have earned.",
    icon: Wallet,
  },
  {
    id: 2,
    number: "03",
    title: "If everything is encrypted, how does finance work?",
    body: "With Zama delegation, Goldsky indexes authorized confidential transfers and delivers amounts into the private reporting layer.",
    icon: CircleDollarSign,
  },
  {
    id: 3,
    number: "04",
    title: "Who decides who gets to see it?",
    body: "An unauthorized auditor is denied. Finance grants one specific payment. The auditor retrieves exactly that payment. Revocation blocks the next request.",
    icon: ShieldCheck,
  },
];

const DEMO_PAYMENTS = [
  { id: "pay-001", stream: "#0012", recipient: "Maya Chen", amount: 6250, date: "Dec 18" },
  { id: "pay-002", stream: "#0015", recipient: "Noah Williams", amount: 4800, date: "Dec 18" },
];

export function DemoClient() {
  const [hidden, hide] = useState(false);
  const [withdrawn, withdraw] = useState(false);
  const [scene, setScene] = useState(0);
  const [auditorState, setAuditorState] = useState<"denied" | "granted" | "revoked">("denied");

  return (
    <div className="demo-root">
      <header className="demo-header">
        <div className="demo-header-inner">
          <Link href="/" aria-label="UNDERFLOW home">
            <UnderflowLogo variant="light" size="sm" />
          </Link>
          <span className="demo-header-label">Guided simulation</span>
          <Link href="/app" className="btn btn-primary btn-sm">
            BSC testnet
            <ArrowUpRight size={15} />
          </Link>
        </div>
      </header>

      <main className="demo-main">
        <div className="container">
          <DataMode />
          <div className="demo-intro">
            <p className="eyebrow eyebrow-lime">Four perspectives · one financial agreement</p>
            <h1>
              If everything is encrypted,
              <br />
              how does finance work?
            </h1>
            <p>
              Walk through the same confidential payment from four points of view:
              public observer, employee, finance administrator and external auditor.
            </p>
          </div>

          <div className="demo-layout">
            <aside className="demo-scene-list">
              {SCENES.map((item) => {
                const Icon = item.icon;
                return (
                  <button
                    key={item.id}
                    type="button"
                    className={cn("demo-scene-button", scene === item.id && "is-active")}
                    onClick={() => setScene(item.id)}
                  >
                    <span className="demo-scene-number mono">{item.number}</span>
                    <span className="demo-scene-icon"><Icon size={16} /></span>
                    <span>{item.title}</span>
                  </button>
                );
              })}
              <div className="demo-scene-note">
                <LockKeyhole size={15} />
                <p>
                  This walkthrough uses sample payments. Switch to BSC testnet to inspect onchain receipts.
                </p>
              </div>
            </aside>

            <section className="demo-stage">
              <div className="demo-stage-top">
                <div>
                  <p className="micro-label">Scene {SCENES[scene].number}</p>
                  <h2>{SCENES[scene].title}</h2>
                  <p>{SCENES[scene].body}</p>
                </div>
                <span className="pill pill-lime">
                  <Sparkles size={12} />
                  Guided flow
                </span>
              </div>

              {scene === 0 && (
                <div className="demo-visual demo-public-stage">
                  <div className="demo-tx-card">
                    <div className="demo-tx-head">
                      <span className="micro-label">BSC Testnet transaction</span>
                      <span className="pill pill-lime"><i className="dot dot-lime" /> Confirmed</span>
                    </div>
                    <div className="demo-tx-hash mono">
                      0x8f3a9b24d1c7e0586a2b4f9d3c7e1a5b8d0f2c6e9a4b7d1c3f5e8a0b2d4c6e8f
                    </div>
                    <div className="demo-tx-grid">
                      <div><span>Contract</span><strong>UnderflowStreams</strong></div>
                      <div><span>Sender</span><strong className="mono">0x2D84…8E17</strong></div>
                      <div><span>Recipient</span><strong className="mono">0x7A3F…91C2</strong></div>
                      <div><span>Schedule</span><strong>Dec 01 → Dec 31</strong></div>
                      <div><span>NFT</span><strong>#{128}</strong></div>
                      <div><span>Status</span><strong>Active</strong></div>
                    </div>
                    <div className="demo-encrypted-value">
                      <span>Total allocation</span>
                      <strong className="mono">••••••••••••</strong>
                      <small><LockKeyhole size={13} /> Encrypted handle</small>
                    </div>
                  </div>
                  <p className="demo-question-line">Can you find the salary?</p>
                </div>
              )}

              {scene === 1 && (
                <div className="demo-visual demo-employee-stage">
                  <div className="demo-finance-card">
                    <span className="micro-label">Available to withdraw</span>
                    <strong>{hidden ? "••••••" : withdrawn ? "1,034.682941" : "1,284.682941"} <small>cUSDC</small></strong>
                    <div className="demo-progress-line"><span style={{ width: "58%" }} /></div>
                    <div className="demo-finance-meta">
                      <span>3 active streams</span>
                      <span className="mono">+0.002315 cUSDC / sec</span>
                    </div>
                  </div>
                  <div className="demo-action-row">
                    <button type="button" disabled={withdrawn || hidden} onClick={() => withdraw(true)} className="btn btn-primary"><Wallet size={15} /> {withdrawn ? "250 withdrawn in demo" : "Simulate withdrawal of 250"}</button>
                    <button type="button" onClick={() => hide(!hidden)} className="btn btn-dark-outline"><EyeOff size={15} /> {hidden ? "Show balance" : "Hide balance"}</button>
                  </div>
                  <p className="demo-question-line">
                    Same transaction. Different visibility.
                  </p>
                </div>
              )}

              {scene === 2 && (
                <div className="demo-visual">
                  <div className="demo-pipeline-row">
                    {["Zama FHE", "Goldsky", "PostgreSQL", "Insights"].map((item, index) => (
                      <div key={item} className="demo-pipeline-node">
                        <span className="demo-pipeline-index">{index + 1}</span>
                        <strong>{item}</strong>
                        <small>{index === 0 ? "Decryption" : index === 1 ? "Turbo Pipeline" : index === 2 ? "Restricted store" : "Reconciled view"}</small>
                      </div>
                    ))}
                  </div>
                  <div className="demo-record-card">
                    <div className="demo-record-head">
                      <span className="micro-label">Authorized settled payments</span>
                      <span className="pill pill-lime">Synchronized</span>
                    </div>
                    <div className="demo-record-amount">{formatCurrency(11050)}</div>
                    <div className="demo-record-rows">
                      {DEMO_PAYMENTS.map((payment) => (
                        <div key={payment.id}>
                          <span className="mono">{payment.date}</span>
                          <span className="mono">{payment.stream}</span>
                          <span>{payment.recipient}</span>
                          <strong>{formatCurrency(payment.amount)}</strong>
                          <span className="pill pill-lime">Reconciled</span>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              )}

              {scene === 3 && (
                <div className="demo-visual demo-auditor-stage">
                  <div className="demo-auditor-controls">
                    <span className="micro-label">Simulated grant control</span>
                    <div>
                      <button
                        type="button"
                        className={cn("btn btn-sm", auditorState === "denied" ? "btn-primary" : "btn-dark-outline")}
                        onClick={() => setAuditorState("denied")}
                      >
                        Before grant
                      </button>
                      <button
                        type="button"
                        className={cn("btn btn-sm", auditorState === "granted" ? "btn-primary" : "btn-dark-outline")}
                        onClick={() => setAuditorState("granted")}
                      >
                        Grant 1 payment
                      </button>
                      <button
                        type="button"
                        className={cn("btn btn-sm", auditorState === "revoked" ? "btn-primary" : "btn-dark-outline")}
                        onClick={() => setAuditorState("revoked")}
                      >
                        Revoke
                      </button>
                    </div>
                  </div>

                  {auditorState === "denied" && (
                    <div className="demo-auditor-denied" role="status">
                      <span className="empty-icon"><LockKeyhole size={22} /></span>
                      <h3>Financial records are private.</h3>
                      <p>This wallet does not have permission to inspect these payments. No rows returned.</p>
                    </div>
                  )}

                  {auditorState === "granted" && (
                    <div className="demo-auditor-granted">
                      <div className="demo-grant-banner">
                        <ShieldCheck size={16} />
                        <span>Grant active · 1 payment authorized · 1 other payment inaccessible</span>
                      </div>
                      <div className="demo-auditor-table">
                        {DEMO_PAYMENTS.map((payment, index) => (
                          <div key={payment.id} className={cn(index === 1 && "is-hidden-row")}>
                            <span className="mono">{payment.stream}</span>
                            <span>{payment.recipient}</span>
                            <strong>{index === 0 ? formatCurrency(payment.amount) : "Not returned"}</strong>
                            <span className={cn("pill", index === 0 ? "pill-lime" : "pill-dark")}>
                              {index === 0 ? <FileCheck size={12} /> : <LockKeyhole size={12} />}
                              {index === 0 ? "Authorized" : "Inaccessible"}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {auditorState === "revoked" && (
                    <div className="demo-auditor-denied demo-auditor-revoked" role="status">
                      <span className="empty-icon"><ShieldOff size={22} /></span>
                      <h3>Your access has ended.</h3>
                      <p>
                        The organization revoked your reporting permissions. Subsequent requests
                        fail and are recorded in the access log.
                      </p>
                    </div>
                  )}
                </div>
              )}

              <div className="demo-stage-footer">
                <button
                  type="button"
                  className="btn btn-dark-outline btn-sm"
                  onClick={() => setScene((value) => Math.max(0, value - 1))}
                  disabled={scene === 0}
                >
                  Previous scene
                </button>
                {scene < SCENES.length - 1 ? (
                  <button
                    type="button"
                    className="btn btn-primary btn-sm"
                    onClick={() => setScene((value) => Math.min(SCENES.length - 1, value + 1))}
                  >
                    Next scene
                    <ArrowRight size={15} />
                  </button>
                ) : (
                  <Link href="/app/demo/insights" className="btn btn-primary btn-sm">
                    Open demo Insights
                    <ArrowRight size={15} />
                  </Link>
                )}
              </div>
            </section>
          </div>

          <div className="demo-bottom-cta">
            <div>
              <p className="micro-label">Ready to test the real flow?</p>
              <h3>Try it on BNB Smart Chain testnet.</h3>
            </div>
            <div className="demo-bottom-actions">
              <Link href="/app/streams/new" className="btn btn-primary">
                Create a stream
                <ArrowUpRight size={16} />
              </Link>
              <Link href="/docs" className="btn btn-dark-outline">
                Read documentation
              </Link>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
