import Link from "next/link";
import {
  ArrowRight,
  ArrowUpRight,
  Check,
  ChevronDown,
  CircleDot,
  Clock,
  Database,
  FileCheck,
  Fingerprint,
  Globe,
  LockKeyhole,
  Network,
  ShieldCheck,
  Waves,
  Wallet,
} from "lucide-react";
import { FlowLinesSvg } from "@/components/ui/FlowLinesSvg";
import { UnderflowLogo } from "@/components/brand/UnderflowLogo";

export function TickerStrip() {
  const items = [
    "Confidential payroll",
    "Continuous grants",
    "Confidential vesting",
    "Personal payments",
    "Permissioned reporting",
    "ERC-721 ownership",
  ];
  return (
    <div className="ticker-strip" aria-label="UNDERFLOW capabilities">
      <div className="ticker-track">
        {[...items, ...items].map((item, index) => (
          <span key={`${item}-${index}`} className="ticker-item">
            <i className="dot dot-lime" />
            {item}
          </span>
        ))}
      </div>
    </div>
  );
}

function MiniCreateArt() {
  return (
    <svg viewBox="0 0 320 120" className="step-art" aria-hidden="true">
      <path d="M16 60H68C96 60 102 30 128 30H202C230 30 238 92 266 92H304" fill="none" stroke="#c1ff00" strokeWidth="1.1" opacity="0.8" />
      <path d="M16 70H70C100 70 108 44 132 44H204C232 44 240 102 270 102H304" fill="none" stroke="#c1ff00" strokeWidth="0.7" opacity="0.35" />
      <path d="M16 80H72C104 80 114 58 136 58H206C234 58 242 112 274 112H304" fill="none" stroke="#c1ff00" strokeWidth="0.7" opacity="0.22" />
      <rect x="2" y="48" width="28" height="28" rx="14" fill="#20252f" stroke="#3b4350" />
      <rect x="290" y="44" width="28" height="28" rx="14" fill="#c1ff00" />
      <circle cx="304" cy="58" r="4" fill="#080d15" />
    </svg>
  );
}

function MiniEncryptArt() {
  return (
    <svg viewBox="0 0 320 120" className="step-art" aria-hidden="true">
      <rect x="14" y="34" width="292" height="52" rx="16" fill="#0d121a" stroke="#303641" />
      <text x="34" y="66" fill="#f6f7f9" fontSize="18" fontWeight="650" fontFamily="Manrope Variable, sans-serif">
        6,000.00
      </text>
      <line x1="148" y1="40" x2="148" y2="80" stroke="#c1ff00" strokeWidth="2" />
      <g fill="#c1ff00">
        <circle cx="174" cy="60" r="3" />
        <circle cx="190" cy="60" r="3" />
        <circle cx="206" cy="60" r="3" />
        <circle cx="222" cy="60" r="3" />
        <circle cx="238" cy="60" r="3" />
        <circle cx="254" cy="60" r="3" />
        <circle cx="270" cy="60" r="3" />
        <circle cx="286" cy="60" r="3" opacity="0.4" />
      </g>
    </svg>
  );
}

function MiniStreamArt() {
  return (
    <svg viewBox="0 0 320 120" className="step-art" aria-hidden="true">
      <path d="M10 88H310" stroke="#303641" strokeWidth="2" strokeLinecap="round" />
      <path d="M10 88H246" stroke="#c1ff00" strokeWidth="2" strokeLinecap="round" />
      <circle cx="246" cy="88" r="7" fill="#f6f7f9" stroke="#080d15" strokeWidth="3" />
      <path d="M18 48C66 48 82 24 124 24S178 66 222 66" fill="none" stroke="#c1ff00" strokeWidth="0.8" opacity="0.4" />
      <path d="M18 56C68 56 86 34 128 34S182 76 226 76" fill="none" stroke="#c1ff00" strokeWidth="0.8" opacity="0.28" />
      <text x="18" y="108" fill="#929bab" fontSize="9" letterSpacing="1.2">
        CONFIRMED ONCHAIN VALUE
      </text>
      <text x="310" y="108" textAnchor="end" fill="#c1ff00" fontSize="10" fontWeight="700">
        58%
      </text>
    </svg>
  );
}

export function HowItWorks() {
  const steps = [
    {
      number: "01",
      title: "Create",
      copy: "Choose a recipient, an allocation and a schedule. Set cancellation, pause and transfer permissions once.",
      art: <MiniCreateArt />,
    },
    {
      number: "02",
      title: "Encrypt",
      copy: "Your financial agreement is encrypted before submission. Zama enables computation over confidential amounts.",
      art: <MiniEncryptArt />,
    },
    {
      number: "03",
      title: "Stream",
      copy: "Recipients accrue earnings continuously and withdraw what they have earned. No transaction every second.",
      art: <MiniStreamArt />,
    },
  ];

  return (
    <section className="landing-section how-section" id="how-it-works">
      <div className="container">
        <div className="section-heading-row reveal">
          <div>
            <p className="eyebrow">How it works</p>
            <h2 className="section-title">Three steps to put money in motion.</h2>
          </div>
          <p className="section-copy">
            One linear streaming engine with configurable permissions. Payroll, grants
            and vesting are presets, not separate financial engines.
          </p>
        </div>

        <div className="steps-grid">
          <div className="steps-connector" aria-hidden="true">
            <FlowLinesSvg lines={4} />
          </div>
          {steps.map((step, index) => (
            <article
              key={step.number}
              className="step-card reveal"
              style={{ transitionDelay: `${index * 80}ms` }}
            >
              <div className="step-card-top">
                <span className="step-number">{step.number}</span>
                <span className="step-index-line" />
              </div>
              <h3>{step.title}</h3>
              <p>{step.copy}</p>
              {step.art}
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}

function UseCaseArt({ variant }: { variant: 0 | 1 | 2 | 3 }) {
  if (variant === 0) {
    return (
      <svg viewBox="0 0 420 150" className="usecase-art" aria-hidden="true">
        {Array.from({ length: 9 }).map((_, index) => (
          <path
            key={index}
            d={`M0 ${38 + index * 9}C102 ${38 + index * 9} 122 ${22 + index * 7} 196 ${22 + index * 7}S292 ${96 + index * 4} 420 ${68 + index * 4}`}
            fill="none"
            stroke="#c1ff00"
            strokeWidth="0.8"
            opacity={0.18 + index * 0.055}
          />
        ))}
      </svg>
    );
  }
  if (variant === 1) {
    return (
      <svg viewBox="0 0 420 150" className="usecase-art" aria-hidden="true">
        {Array.from({ length: 8 }).map((_, index) => {
          const offset = index * 8;
          return (
            <path
              key={index}
              d={`M8 ${32 + offset}H150C190 ${32 + offset} 196 ${20 + offset} 222 ${20 + offset}H284C316 ${20 + offset} 330 ${124 - offset * 0.35} 366 ${124 - offset * 0.35}H412`}
              fill="none"
              stroke="#c1ff00"
              strokeWidth="0.85"
              opacity={0.5 - index * 0.035}
            />
          );
        })}
      </svg>
    );
  }
  if (variant === 2) {
    return (
      <svg viewBox="0 0 420 150" className="usecase-art" aria-hidden="true">
        {Array.from({ length: 7 }).map((_, index) => (
          <path
            key={index}
            d={`M20 ${128 - index * 8}C104 ${128 - index * 8} 128 ${24 + index * 6} 202 ${24 + index * 6}C276 ${24 + index * 6} 292 ${104 - index * 5} 400 ${104 - index * 5}`}
            fill="none"
            stroke="#c1ff00"
            strokeWidth="0.85"
            opacity={0.55 - index * 0.045}
          />
        ))}
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 420 150" className="usecase-art" aria-hidden="true">
      <path d="M12 102C78 102 96 36 154 36H252C304 36 322 104 398 104" fill="none" stroke="#c1ff00" strokeWidth="1.1" />
      {Array.from({ length: 6 }).map((_, index) => (
        <path
          key={index}
          d={`M12 ${108 + index * 4}C80 ${108 + index * 4} 100 ${44 + index * 6} 156 ${44 + index * 6}H250C302 ${44 + index * 6} 322 ${110 + index * 3} 408 ${110 + index * 3}`}
          fill="none"
          stroke="#c1ff00"
          strokeWidth="0.65"
          opacity={0.26 - index * 0.025}
        />
      ))}
      <circle cx="154" cy="36" r="4" fill="#c1ff00" />
      <circle cx="252" cy="36" r="4" fill="#f6f7f9" />
    </svg>
  );
}

export function UseCases() {
  const cases = [
    {
      title: "Payroll",
      copy: "Pay contributors continuously without publishing their compensation.",
      meta: "Teams · DAOs",
      variant: 0 as const,
      className: "use-case-card use-case-wide",
    },
    {
      title: "Grants",
      copy: "Distribute ecosystem funding over time while maintaining confidential financial terms.",
      meta: "Foundations · Public goods",
      variant: 1 as const,
      className: "use-case-card",
    },
    {
      title: "Vesting",
      copy: "Release token allocations according to transparent schedules with confidential amounts.",
      meta: "Protocols · Contributors",
      variant: 2 as const,
      className: "use-case-card",
    },
    {
      title: "Personal payments",
      copy: "Support family members, collaborators and creators through continuous payments.",
      meta: "Individuals · Creators",
      variant: 3 as const,
      className: "use-case-card use-case-wide",
    },
  ];

  return (
    <section className="landing-section usecases-section">
      <div className="container">
        <div className="section-heading-row reveal">
          <div>
            <p className="eyebrow">Use cases</p>
            <h2 className="section-title">One stream. Different financial agreements.</h2>
          </div>
          <p className="section-copy">
            The same protocol supports recurring compensation, grants, vesting and
            personal support without separate financial engines.
          </p>
        </div>

        <div className="use-case-grid">
          {cases.map((item, index) => (
            <article
              key={item.title}
              className={`${item.className} reveal`}
              style={{ transitionDelay: `${index * 70}ms` }}
            >
              <div className="use-case-head">
                <span className="micro-label">{item.meta}</span>
                <ArrowUpRight size={18} className="use-case-arrow" />
              </div>
              <h3>{item.title}</h3>
              <p>{item.copy}</p>
              <div className="use-case-art-wrap">
                <UseCaseArt variant={item.variant} />
              </div>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}

export function TechnologySection() {
  const technologies = [
    {
      name: "Zama FHE",
      detail: "Encrypted financial computation and authorized decryption.",
      icon: <LockKeyhole size={20} />,
      className: "tech-card tech-card-wide",
    },
    {
      name: "BNB Smart Chain",
      detail: "Smart contract execution and payment settlement on testnet.",
      icon: <Network size={20} />,
      className: "tech-card",
    },
    {
      name: "Goldsky",
      detail: "Authorized confidential transfer indexing and financial data delivery.",
      icon: <Database size={20} />,
      className: "tech-card",
    },
    {
      name: "ERC-7984",
      detail: "Confidential token standard for encrypted balances and transfers.",
      icon: <Fingerprint size={20} />,
      className: "tech-card",
    },
    {
      name: "ERC-721",
      detail: "Transferable stream ownership representing remaining entitlement.",
      icon: <FileCheck size={20} />,
      className: "tech-card tech-card-wide",
    },
  ];

  return (
    <section className="landing-section tech-section" id="technology">
      <div className="container">
        <div className="section-heading-row reveal">
          <div>
            <p className="eyebrow">Technology</p>
            <h2 className="section-title">Built on confidential infrastructure.</h2>
          </div>
          <p className="section-copy">
            Encryption and computation live onchain. Authorized transfer data moves
            into a private reporting layer. Ownership is represented by a standard NFT.
          </p>
        </div>

        <div className="tech-grid">
          {technologies.map((tech, index) => (
            <article
              key={tech.name}
              className={`${tech.className} reveal`}
              style={{ transitionDelay: `${index * 55}ms` }}
            >
              <span className="tech-icon">{tech.icon}</span>
              <h3>{tech.name}</h3>
              <p>{tech.detail}</p>
              <span className="tech-rule" />
            </article>
          ))}
        </div>

        <p className="fine-print tech-disclaimer reveal">
          Technology names and marks belong to their respective owners. Their use here
          describes infrastructure dependencies and does not imply formal partnership,
          endorsement or production certification.
        </p>
      </div>
    </section>
  );
}

export function PrivacyTransparency() {
  return (
    <section className="landing-section transparency-section" id="transparency">
      <div className="container">
        <div className="section-heading-row reveal">
          <div>
            <p className="eyebrow">Privacy transparency</p>
            <h2 className="section-title">What stays private?</h2>
          </div>
          <p className="section-copy">
            Confidentiality is precise, not magical. Here is what UNDERFLOW protects,
            what remains public and where the boundaries are.
          </p>
        </div>

        <div className="transparency-grid reveal">
          <div className="transparency-card transparency-protected">
            <div className="transparency-card-head">
              <span className="transparency-icon">
                <LockKeyhole size={19} />
              </span>
              <div>
                <p className="micro-label">Protected by default</p>
                <h3>Numbers stay yours</h3>
              </div>
            </div>
            <ul className="check-list">
              {[
                "Stream allocations and total funded amounts",
                "Payment amounts and confidential token balances",
                "Accrued earnings and withdrawable entitlement",
                "Confidential rates and private financial calculations",
                "Auditor access scopes and grant commitments",
              ].map((item) => (
                <li key={item}>
                  <Check size={15} />
                  {item}
                </li>
              ))}
            </ul>
          </div>

          <div className="transparency-card">
            <div className="transparency-card-head">
              <span className="transparency-icon transparency-icon-eye">
                <Globe size={19} />
              </span>
              <div>
                <p className="micro-label">Public onchain</p>
                <h3>Verifiable by anyone</h3>
              </div>
            </div>
            <ul className="check-list check-list-muted">
              {[
                "Wallet addresses and transaction timing",
                "Interaction frequency and contract calls",
                "Stream schedules and lifecycle status",
                "Stream NFT ownership and transfers",
                "Permission transactions and contract events",
              ].map((item) => (
                <li key={item}>
                  <CircleDot size={14} />
                  {item}
                </li>
              ))}
            </ul>
          </div>
        </div>

        <div className="limitations-grid reveal">
          <article>
            <span className="limitation-index">A</span>
            <h4>Authorized people can copy information</h4>
            <p>Revocation blocks future retrieval through UNDERFLOW. It cannot erase what someone already viewed or downloaded.</p>
          </article>
          <article>
            <span className="limitation-index">B</span>
            <h4>Metadata can reveal relationships</h4>
            <p>Wallet addresses, timing and stream schedules remain public. Confidentiality protects amounts, not the existence of a relationship.</p>
          </article>
          <article>
            <span className="limitation-index">C</span>
            <h4>Delegation and access are different</h4>
            <p>Zama delegation authorizes decryption. UNDERFLOW grants narrow which people and records can be retrieved in the application.</p>
          </article>
          <article>
            <span className="limitation-index">D</span>
            <h4>Offchain reporting needs protection</h4>
            <p>The Goldsky pipeline and PostgreSQL store authorized records. They must be isolated, encrypted and kept away from public caching.</p>
          </article>
        </div>

        <div className="transparency-cta reveal">
          <p>Read the full model, including revocation limits and the Goldsky pipeline boundary.</p>
          <Link href="/docs#privacy" className="btn btn-secondary">
            Read the privacy model
            <ArrowUpRight size={16} />
          </Link>
        </div>
      </div>
    </section>
  );
}

export function FaqSection() {
  const faqs = [
    {
      q: "Is my wallet address hidden?",
      a: "No. Wallet addresses and transaction metadata remain visible onchain. Financial amounts are confidential by default.",
    },
    {
      q: "Does UNDERFLOW send a transaction every second?",
      a: "No. Entitlement accrues over time and is calculated when the contract is interacted with. The interface shows a local estimate between confirmed onchain calculations.",
    },
    {
      q: "Who can see my earnings?",
      a: "Authorized participants can access the confidential information covered by their permissions. Finance teams use a separate delegation and scoped reporting grants control auditors.",
    },
    {
      q: "Can an employer take back money I have earned?",
      a: "The cancellation mechanism protects already accrued entitlement and returns only unearned funds to the sender. Non-cancelable streams enforce that restriction at the contract level.",
    },
    {
      q: "Can I transfer my stream?",
      a: "Yes, when the agreement was created with transferability enabled. The associated ERC-721 NFT represents the right to receive the remaining unpaid entitlement.",
    },
    {
      q: "Can an auditor move my funds?",
      a: "No. Auditor permissions provide reporting access only. They do not grant withdrawal, cancellation, transfer or spending authority.",
    },
    {
      q: "What happens when access is revoked?",
      a: "Future retrieval through the revoked permission is blocked and active reporting sessions are invalidated. Previously retrieved or copied information cannot be erased.",
    },
    {
      q: "Is UNDERFLOW audited?",
      a: "The hackathon release is experimental testnet software and is not independently audited unless an audit is completed and published.",
    },
  ];

  return (
    <section className="landing-section faq-section" id="faq">
      <div className="container">
        <div className="faq-layout">
          <div className="faq-intro reveal">
            <p className="eyebrow">FAQ</p>
            <h2 className="section-title">Straight answers.</h2>
            <p className="section-copy section-copy-left">
              Confidentiality is a spectrum. These are the practical limits of the
              hackathon release.
            </p>
          </div>

          <div className="faq-list reveal">
            {faqs.map((item, index) => (
              <details key={item.q} className="faq-item" open={index === 0}>
                <summary>
                  <span>{item.q}</span>
                  <ChevronDown size={18} className="faq-chevron" />
                </summary>
                <p>{item.a}</p>
              </details>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}

export function FinalCta() {
  return (
    <section className="final-cta">
      <div className="final-cta-lines" aria-hidden="true">
        <svg viewBox="0 0 1440 620" preserveAspectRatio="xMidYMid slice">
          {Array.from({ length: 18 }).map((_, index) => {
            const spread = index - 9;
            return (
              <path
                key={index}
                d={`M-40 ${170 + spread * 19}C260 ${170 + spread * 19} 410 ${465 + spread * 5} 720 ${465 + spread * 5}C1030 ${465 + spread * 5} 1180 ${170 + spread * 19} 1480 ${170 + spread * 19}`}
                fill="none"
                stroke="#c1ff00"
                strokeWidth={index === 9 ? 1.4 : 0.8}
                opacity={0.18 + (1 - Math.abs(spread) / 10) * 0.42}
              />
            );
          })}
        </svg>
      </div>
      <div className="container final-cta-inner">
        <div className="final-cta-mark">
          <UnderflowLogo variant="lime" markOnly size="lg" />
        </div>
        <p className="eyebrow eyebrow-lime">Confidential payments, continuously</p>
        <h2>
          Let money flow.
          <br />
          Keep the numbers yours.
        </h2>
        <p>
          Create your first confidential payment stream on BNB Smart Chain testnet.
        </p>
        <div className="final-cta-actions">
          <Link href="/app/streams/new" className="btn btn-primary btn-lg">
            Launch UNDERFLOW
            <ArrowUpRight size={18} />
          </Link>
          <Link href="/demo/compact" className="btn btn-dark-outline btn-lg">
            Explore the guided demo
            <ArrowRight size={18} />
          </Link>
        </div>
        <span className="final-cta-note">
          <ShieldCheck size={15} />
          Experimental testnet software. Do not use real funds.
        </span>
      </div>
    </section>
  );
}

export function LandingFooter() {
  return (
    <footer className="landing-footer">
      <div className="container">
        <div className="footer-grid">
          <div className="footer-brand">
            <UnderflowLogo variant="light" />
            <p>Money moves. Numbers stay private.</p>
            <span className="footer-social">
              <a href="/docs#contracts">Contracts</a>
              <a href="https://x.com" target="_blank" rel="noreferrer">X</a>
            </span>
          </div>
          <div>
            <h4>Product</h4>
            <Link href="/app">Overview</Link>
            <Link href="/app/streams">Streams</Link>
            <Link href="/app/insights">Insights</Link>
            <Link href="/app/streams/new">Create a stream</Link>
          </div>
          <div>
            <h4>Resources</h4>
            <Link href="/docs">Documentation</Link>
            <Link href="/docs#privacy">Privacy model</Link>
            <Link href="/docs#security">Security &amp; limits</Link>
            <Link href="/demo/compact">Demo</Link>
          </div>
          <div>
            <h4>Infrastructure</h4>
            <a href="https://www.zama.org" target="_blank" rel="noreferrer">Zama</a>
            <a href="https://goldsky.com" target="_blank" rel="noreferrer">Goldsky</a>
            <a href="https://www.bnbchain.org" target="_blank" rel="noreferrer">BNB Chain</a>
            <a href="https://testnet.bscscan.com" target="_blank" rel="noreferrer">BscScan</a>
          </div>
        </div>
        <div className="footer-bottom">
          <span>© 2026 UNDERFLOW</span>
          <span>Built for the BNB Chain Privacy Hackathon · Zama Developer Program Season 6</span>
          <span>Experimental testnet software. Do not use real funds.</span>
        </div>
      </div>
    </footer>
  );
}
