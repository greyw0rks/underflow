"use client";

import { useMemo, useState } from "react";
import { ArrowLeftRight, ArrowUpRight, ShieldCheck } from "lucide-react";
import { UnderflowLogo } from "@/components/brand/UnderflowLogo";
import { cn, shortAddress } from "@/lib/format";

const START_DATE = "DEC 01, 2026";
const END_DATE = "DEC 31, 2026";
const PROGRESS = 0.58;

function buildGuilloche(seed: number) {
  const curves: string[] = [];
  for (let line = 0; line < 20; line += 1) {
    const phase = (line / 20) * Math.PI * 2 + seed * 0.37;
    const points: string[] = [];
    for (let step = 0; step <= 120; step += 1) {
      const t = (step / 120) * Math.PI * 2;
      const x =
        475 +
        Math.cos(t * 3 + phase) * (88 + (line % 3) * 7) +
        Math.sin(t * 2 - phase) * 32;
      const y =
        196 +
        Math.sin(t * 2 + phase) * (74 + ((line + 1) % 4) * 5) +
        Math.cos(t * 5 + phase) * 14;
      points.push(`${step === 0 ? "M" : "L"} ${x.toFixed(1)} ${y.toFixed(1)}`);
    }
    curves.push(points.join(" "));
  }
  return curves;
}

export function NftCertificateSection() {
  const [transferred, setTransferred] = useState(false);
  const curves = useMemo(() => buildGuilloche(12), []);
  const currentOwner = transferred ? "0x8B7E…4F20" : "Maya Chen";
  const previousOwner = transferred ? "Maya Chen" : "Original recipient";

  return (
    <section className="landing-section nft-section" id="ownership">
      <div className="container">
        <div className="nft-grid">
          <div className="nft-copy reveal">
            <p className="eyebrow">ERC-721 stream ownership</p>
            <h2 className="section-title">A stream you can own.</h2>
            <p className="section-copy section-copy-left">
              Every stream has an associated NFT representing the right to receive its
              remaining unpaid entitlement. Transferable agreements can move to another
              wallet without publishing the financial amount.
            </p>

            <div className="nft-points">
              <div>
                <span className="point-index">01</span>
                <p>Public metadata stays readable: stream ID, token, schedule, status and owner.</p>
              </div>
              <div>
                <span className="point-index">02</span>
                <p>Allocation, earnings, rates and remaining entitlement stay confidential.</p>
              </div>
              <div>
                <span className="point-index">03</span>
                <p>Ownership transfer immediately changes who can withdraw future entitlement.</p>
              </div>
            </div>

            <div className="nft-transfer-demo">
              <div className="wallet-node">
                <span className="micro-label">Sender</span>
                <strong>Acme Studio</strong>
                <small className="mono">0x2D84…8E17</small>
              </div>
              <div className="transfer-path" aria-hidden="true">
                <span className="transfer-path-line" />
                <ArrowLeftRight size={18} />
              </div>
              <div className={cn("wallet-node wallet-node-owner", transferred && "is-swapped")}>
                <span className="micro-label">Current owner</span>
                <strong key={currentOwner}>{currentOwner}</strong>
                <small className="mono">
                  {transferred ? "0x8B7E…4F20" : "0x7A3F…91C2"}
                </small>
              </div>
            </div>

            <button
              type="button"
              className={cn("btn", transferred ? "btn-dark-outline" : "btn-primary")}
              onClick={() => setTransferred((value) => !value)}
            >
              {transferred ? "Reset transfer demo" : "Transfer stream NFT"}
              <ArrowUpRight size={16} />
            </button>

            <p className="warning-copy" role="status">
              <ShieldCheck size={15} />
              {transferred
                ? `Transfer complete. Remaining unpaid entitlement now belongs to ${currentOwner}. ${previousOwner} can no longer withdraw.`
                : "Transferring gives the new owner the right to claim remaining unpaid earnings. The previous owner loses future withdrawal rights."}
            </p>
          </div>

          <div className="certificate-stage reveal">
            <div className="certificate-glow" aria-hidden="true" />
            <div className="certificate-tilt">
              <svg
                className="certificate-svg"
                viewBox="0 0 640 380"
                role="img"
                aria-label="UNDERFLOW confidential stream certificate for stream 0012"
              >
                <defs>
                  <linearGradient id="cert-surface" x1="0" y1="0" x2="1" y2="1">
                    <stop offset="0%" stopColor="#171d27" />
                    <stop offset="62%" stopColor="#10151e" />
                    <stop offset="100%" stopColor="#0b1018" />
                  </linearGradient>
                  <linearGradient id="cert-lime" x1="0" y1="0" x2="1" y2="0">
                    <stop offset="0%" stopColor="#9fd400" />
                    <stop offset="100%" stopColor="#d7ff60" />
                  </linearGradient>
                  <clipPath id="cert-pattern-clip">
                    <rect x="352" y="88" width="250" height="212" rx="18" />
                  </clipPath>
                </defs>

                <rect x="0.5" y="0.5" width="639" height="379" rx="26" fill="url(#cert-surface)" stroke="#343b48" />
                <rect x="14" y="14" width="612" height="352" rx="18" fill="none" stroke="#282f3b" />

                <g transform="translate(32 30) scale(0.5)">
                  <path
                    d="M2.5 7.5H13.2C16.7 7.5 18.5 9.8 18.5 13V20.2C18.5 24.1 21 26.5 25 26.5C29 26.5 31.5 24.1 31.5 20.2V13C31.5 9.8 33.3 7.5 36.8 7.5H49.5"
                    fill="none"
                    stroke="#c1ff00"
                    strokeWidth="3.6"
                    strokeLinecap="round"
                  />
                </g>
                <text x="64" y="45" fill="#f6f7f9" fontSize="12" fontWeight="750" letterSpacing="1.4">
                  UNDERFLOW
                </text>
                <text x="608" y="45" fill="#929bab" fontSize="9" textAnchor="end" letterSpacing="1.5">
                  CONFIDENTIAL STREAM CERTIFICATE
                </text>

                <line x1="32" y1="64" x2="608" y2="64" stroke="#2b323e" />

                <text x="32" y="98" fill="#929bab" fontSize="9" letterSpacing="1.5">
                  STREAM ID
                </text>
                <text x="32" y="148" fill="#f6f7f9" fontSize="50" fontWeight="700" letterSpacing="-2.5">
                  #0012
                </text>

                <rect x="32" y="168" width="72" height="26" rx="13" fill="#c1ff00" />
                <text x="68" y="185" fill="#080d15" fontSize="11" fontWeight="700" textAnchor="middle">
                  cUSDC
                </text>

                <text x="32" y="226" fill="#929bab" fontSize="8.5" letterSpacing="1.4">
                  START
                </text>
                <text x="32" y="242" fill="#f6f7f9" fontSize="11" fontWeight="600">
                  {START_DATE}
                </text>
                <text x="32" y="268" fill="#929bab" fontSize="8.5" letterSpacing="1.4">
                  END
                </text>
                <text x="32" y="284" fill="#f6f7f9" fontSize="11" fontWeight="600">
                  {END_DATE}
                </text>

                <rect x="32" y="303" width="78" height="24" rx="12" fill="#1d2a1d" stroke="#3e5722" />
                <circle cx="45" cy="315" r="3" fill="#c1ff00" />
                <text x="54" y="318.5" fill="#d7ff60" fontSize="10" fontWeight="600">
                  Active
                </text>

                <rect x="352" y="88" width="250" height="212" rx="18" fill="#0b1018" stroke="#252c37" />
                <g clipPath="url(#cert-pattern-clip)" fill="none">
                  {curves.map((curve, index) => (
                    <path
                      key={curve}
                      d={curve}
                      stroke={index % 5 === 0 ? "#d7ff60" : "#c1ff00"}
                      strokeWidth={index % 5 === 0 ? 1.05 : 0.68}
                      opacity={index % 5 === 0 ? 0.6 : 0.26 + (index % 4) * 0.05}
                    />
                  ))}
                  <circle cx="475" cy="196" r="32" fill="#0b1018" stroke="#303823" />
                  <text x="475" y="192" fill="#f6f7f9" fontSize="8" textAnchor="middle" letterSpacing="1.2">
                    PUBLIC
                  </text>
                  <text x="475" y="204" fill="#c1ff00" fontSize="8.5" textAnchor="middle" fontWeight="700">
                    FLOW PATTERN
                  </text>
                </g>

                <text x="352" y="86" fill="#6d7686" fontSize="7.5" letterSpacing="1.4">
                  DETERMINISTIC · PUBLIC METADATA ONLY
                </text>

                <line x1="32" y1="338" x2="608" y2="338" stroke="#2b323e" strokeWidth="3" strokeLinecap="round" />
                <line
                  x1="32"
                  y1="338"
                  x2={32 + 576 * PROGRESS}
                  y2="338"
                  stroke="url(#cert-lime)"
                  strokeWidth="3"
                  strokeLinecap="round"
                />
                <circle cx={32 + 576 * PROGRESS} cy="338" r="5" fill="#f6f7f9" stroke="#080d15" strokeWidth="2" />
                <text x="32" y="360" fill="#929bab" fontSize="8" letterSpacing="1.1">
                  TIME ELAPSED
                </text>
                <text x="608" y="360" fill="#c1ff00" fontSize="8.5" textAnchor="end" fontWeight="700">
                  {Math.round(PROGRESS * 100)}%
                </text>
              </svg>
            </div>

            <div className="certificate-meta-strip">
              <span>
                <i className="dot dot-lime" />
                NFT #{transferred ? "128" : "128"} · {currentOwner}
              </span>
              <span className="mono">ERC-721</span>
            </div>

            <div className="certificate-owner-float">
              <span className="micro-label">Current owner</span>
              <strong>{shortAddress(transferred ? "0x8B7E...4F20" : "0x7A3F...91C2")}</strong>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
