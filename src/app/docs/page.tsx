import {legacy,v2,nextEscrow} from "@/lib/deployments";
import {launch} from "@/lib/launch";
import Link from "next/link";
import {
  ArrowUpRight,
  Database,
  FileCheck,
  Fingerprint,
  KeyRound,
  LockKeyhole,
  Network,
  ShieldCheck,
} from "lucide-react";
import { UnderflowLogo } from "@/components/brand/UnderflowLogo";

const SECTIONS = [
  { id: "overview", label: "Overview" },
  { id: "streams", label: "Streaming" },
  { id: "launch", label: "Launch" },
  { id: "privacy", label: "What UNDERFLOW protects" },
  { id: "insights", label: "Permissioned visibility" },
  { id: "goldsky", label: "Goldsky & reconciliation" },
  { id: "security", label: "Security & limits" },
  { id: "contracts", label: "Contracts & network" },
];

export default function DocsPage() {
  return (
    <div className="docs-root">
      <header className="docs-header">
        <div className="docs-header-inner">
          <Link href="/" aria-label="UNDERFLOW home">
            <UnderflowLogo variant="light" size="sm" />
          </Link>
          <nav className="docs-header-nav">
            <Link href="/">Product</Link>
            <Link href="/demo">Demo</Link>
            <Link href="/app">Launch app</Link>
            <a href="#contracts">Contracts</a></nav>
        </div>
      </header>

      <div className="docs-layout">
        <aside className="docs-sidebar">
          <p className="micro-label">Documentation</p>
          <nav aria-label="Documentation sections">
            {SECTIONS.map((section) => (
              <a key={section.id} href={`#${section.id}`}>
                {section.label}
              </a>
            ))}
          </nav>
          <div className="docs-sidebar-note">
            <LockKeyhole size={15} />
            <p>Hackathon release · experimental testnet software · unaudited</p>
          </div>
        </aside>

        <main className="docs-content">
          <div className="docs-hero">
            <p className="eyebrow eyebrow-lime">UNDERFLOW documentation</p>
            <h1>Confidential payments, continuously.</h1>
            <p>
              UNDERFLOW combines confidential token streaming with permissioned financial
              reporting. Employees receive continuous payments. Finance teams reconcile what
              they are authorized to inspect. Auditors see only what is explicitly granted.
            </p>
            <div className="docs-hero-tags">
              <span><Network size={14} /> BNB Smart Chain Testnet</span>
              <span><Fingerprint size={14} /> ERC-7984</span>
              <span><FileCheck size={14} /> ERC-721</span>
              <span><Database size={14} /> Goldsky</span>
            </div>
          </div>

          <section id="overview" className="docs-section">
            <h2>Overview</h2>
            <p>
              Public blockchains expose payment amounts to anyone who knows a wallet address.
              Confidential tokens protect those amounts, but create an operational problem:
              how does a finance team reconcile payments it cannot read?
            </p>
            <p>
              UNDERFLOW answers with two connected products. <strong>Streams</strong> handles
              continuous confidential agreements and their ERC-721 ownership.{" "}
              <strong>Insights</strong> handles permissioned reconciliation and scoped auditor
              access. Zama FHE powers encrypted computation and authorized decryption;
              Goldsky delivers authorized confidential transfer records into a private
              PostgreSQL layer.
            </p>
            <div className="docs-callout">
              <ShieldCheck size={18} />
              <p>
                Money moves. Numbers stay private. Wallet addresses, schedules and lifecycle
                status remain public. Allocations, accrual and withdrawal amounts stay encrypted
                by default.
              </p>
            </div>
          </section>

          <section id="streams" className="docs-section">
            <h2>Streaming mechanics</h2>
            <p>
              Streams accrue on the confidential amount actually transferred. Even a successful opening may fund zero. Reveal totals to verify funding. Accrual is based on confirmed
              blockchain timestamps and integer token units, capped at the schedule duration:
            </p>
            <pre className="docs-code" tabIndex={0}>
{`Accrued = floor(allocation × active_elapsed / duration)
Withdrawable = accrued − previously_withdrawn`}
            </pre>
            <p>
              Paused periods are excluded from active elapsed time. On resume, the effective
              end date extends by the paused duration. Cancellation stops additional accrual,
              reserves unpaid earned entitlement for the recipient, and requests a refund of unearned tokens. Verify actual payouts separately. On Next, reveal totals to compare the calculated and actual refunds. The sender can retry a short refund. V1 and V2 have no retry.</p>
            <p>
              Reconcile actual transfers against the funded amount.
            </p>
            <pre className="docs-code" tabIndex={0}>
{`recipient_payments + sender_refunds + remaining_escrow = actual_funded_allocation`}
            </pre>
            <ul className="docs-list">
              <li>Linear streaming with immediate or scheduled starts.</li>
              <li>Cancelable or non-cancelable, enforced at the contract level.</li>
              <li>Pausable or non-pausable, with explicit resume policy.</li>
              <li>Transferable or non-transferable ERC-721 stream ownership.</li>
              <li>No transaction every second; entitlement is computed on interaction.</li>
            </ul>
          </section>

          <section id="launch" className="docs-section">
            <h2>Fixed-price test rounds</h2>
            <p><Link href="/app/launch">Launch</Link> issues 20 test NOVA per cUSDCMock of target into escrow. The target is also the cap. Creators choose a contribution window and vesting period. Each wallet has one entry per round. The contract caps the actual debit at remaining capacity. A zero debit consumes the entry.</p>
            <p>After close, anyone can seal the round and submit the signed public result. Success unlocks 10% at close and streams the remainder to the contributing wallet. Claiming late preserves accrual. Failed rounds let investors recover actual contributions. The project wallet separately collects proceeds or returned inventory.</p>
            <p>Launch Insights reads your position directly through your wallet. Goldsky indexes both tokens for Launch. The public feed matches transfers against BSC receipts and omits amounts. Stream auditor grants do not include Launch. When a round is oversubscribed, the contract debits only the remaining capacity in transaction order. Any excess stays in the wallet. Even encrypted contributions can be inferred from public targets, participation and outcomes. Use valueless test tokens only.</p>
            <a href={"https://testnet.bscscan.com/address/"+launch} target="_blank" rel="noreferrer">Launch and ERC-7984 NOVA on BscScan ↗</a>
          </section>
          <section id="privacy" className="docs-section">
            <h2>What UNDERFLOW protects</h2>
            <div className="docs-two-col">
              <div className="docs-privacy-card docs-privacy-protected">
                <LockKeyhole size={18} />
                <h3>Protected onchain</h3>
                <ul>
                  <li>Stream allocations and funded totals</li>
                  <li>Payment amounts and confidential balances</li>
                  <li>Accrued earnings and withdrawable entitlement</li>
                  <li>Confidential rates and authorized calculations</li>
                  
                </ul>
              </div>
              <div className="docs-privacy-card">
                <ShieldCheck size={18} />
                <h3>Public onchain</h3>
                <ul>
                  <li>Wallet addresses and transaction timing</li>
                  <li>Contract interactions and frequency</li>
                  <li>Stream schedules and lifecycle status</li>
                  <li>Stream NFT ownership and transfer history</li>
                  <li>Grant scopes, selected payment IDs, dates and auditor addresses</li>
                </ul>
              </div>
            </div>
            <h3>Team access</h3>
            <p>Open <a href="/app/team">Team</a> with a BSC testnet wallet. Sign the one-time message to start an eight-hour session. Sign out before sharing a device. The server stores session identifiers as hashes and uses an HTTP-only cookie.</p>
            <p>Team names, contact labels, wallet addresses, roles, invitations, notification read status, linked stream IDs and activity are stored offchain. Members can see the roster, contacts and links. Use test aliases only. Contact changes remain in activity history by wallet address. Owners and admins also see pending invitations and recent activity. Leaving a team does not erase its history.</p>
            <p>Owners manage admins and ownership. Admins can manage editors and viewers. Editors can share streams they sent. Viewers can read the workspace. No team role grants spending or decryption rights.</p>
            <h3>Team payment approvals</h3>
            <p>In Team, open Approvals and load requests. The owner sets a per-plan cap, daily cap in UTC and one or two required approvals. Owners, admins and editors can propose up to eight openings. Each reviewer must be another owner or admin. Only the requester signs the payment. Requests expire after 24 hours. Personal streams and direct wallet payments are outside team limits.</p>
            <p>Use test data only. Unlike personal drafts, team requests store readable amounts, recipients and schedules in the team database. The requester and current owners and admins can review open allocations. Database operators can access retained records even after expiry. Journal and export access is logged. Owner and admin JSON exports omit allocations but contain wallet identifiers. Protect downloaded files.</p>
            <p>Release consumes the full daily allowance for that request even if signing fails. Check your wallet history before retrying. A release records permission to submit. Verify the receipt and actual amounts separately.</p>
            <h3>Payroll and vesting</h3>
            <p>In <a href="/app/streams/new?preset=payroll">Payroll</a>, add up to 50 wallets or import a CSV with recipient and amount columns. Review each address and amount. The queue stays in memory unless you save an encrypted draft. Each stream needs separate approval. Check its funded total before proceeding. Revoke the operator when finished.</p>
            <p>For <a href="/app/streams/new?preset=vesting">vesting</a>, choose a future start and duration. The funded balance unlocks linearly. Pause, cancellation and transfer stay disabled.</p>
            <p>Encrypted drafts use one browser slot per sending wallet and workflow. Save your plan with a unique passphrase and download a fresh backup after payment activity. Restore on the same chain and wallet. An old backup may omit later payments. If interrupted, check wallet history and reconcile the receipt before signing again. Receipt checks cannot prove the confidential funded amount.</p>
            <p>For cliff vesting, the first locked stream starts at the cliff and accrues over 60 seconds. A separate locked stream starts one minute later for the remainder. Fund both before the cliff. For milestone grants, confirm each deliverable manually before funding its stream. Unfunded milestones depend on the sender.</p>
            <h3>Automated payroll requests</h3>
            <p>In Team → Approvals, select Automate payroll requests on a new request. Schedule 2–12 periods spaced 7, 14 or 30 days apart. Each period gets a separate approval window up to 24 hours before its start. Review and sign each run in time. Missed periods are skipped. Stop a schedule to cancel its pending requests.</p>
            <h3>Onchain milestone approvals</h3>
            <p>The <a href="/app/milestones">milestone vault</a> is a separate testnet contract outside Team limits. Fund each milestone separately. Two or more independent reviewers must attest to the same terms. Once quorum is reached, only the recipient can claim. Otherwise the sponsor can reclaim after expiry. Verify actual deposits and revoke the operator after funding.</p>
            <h3>Developer API</h3>
            <p>Read public metadata at <a href="/api/v1/streams">/api/v1/streams</a> or query /api/v1/milestones?id=1 with an existing award ID. SDK 0.5.0 includes typed readers and a server webhook verifier. Outbound events require operator configuration.</p>
            <p>Team sign-in supports deployed ERC-1271 wallets on BSC testnet. In <a href="/app/team">Team</a>, owners can open Access to verify domain control by DNS TXT for 30 days and issue revocable server keys. A domain badge confirms control at the time of verification only.</p>
            <p>Use the SDK team client with /api/v1/team to read statuses or send a draft for owner review. Keep the key on your server. Payment approvals and signing stay in the dashboard.</p>
            <p>Team owners and admins can open Reports to review request volumes, upcoming payroll and skipped periods over 7, 30 or 90 days. Totals show requested and authorized test tokens. Check private settlement in Approvals before marking anything paid. CSV downloads contain counts only.</p>
            <p>Owners and admins can export encrypted audit files from the audit journal. Open them there or with the SDK audit module. Store the passphrase separately. Underflow cannot recover it.</p>
            <h3>Important limitations</h3>
            <ul className="docs-list">
              <li>Authorized people can copy information they receive. Revocation cannot erase it.</li>
              <li>Public metadata can reveal financial relationships even when amounts are hidden.</li>
              <li>Wrapping and unwrapping may expose standard-token amounts outside ERC-7984.</li>
              <li>Confidential transfer indexing creates sensitive offchain records requiring protection.</li>
              <li>Zama delegation and UNDERFLOW grants have separate security boundaries.</li>
            </ul>
          </section>

          <section id="insights" className="docs-section">
            <h2>Permissioned financial visibility</h2>
            <p>
              Insights supports two separate forms of permission on BSC testnet.</p>
            <div className="docs-layer-grid">
              <div>
                <span className="docs-layer-number">01</span>
                <h3>Zama delegation</h3>
                <p>
                  The one-hour Goldsky delegation can reveal eligible historical balances and transfers for the token. It is broader than selecting individual settlement IDs. Revoking access cannot erase data already copied.
                </p>
              </div>
              <div>
                <span className="docs-layer-number">02</span>
                <h3>UNDERFLOW authorization</h3>
                <p>
                  Next and V2 senders select existing settlement IDs, a reader, a period and an expiry. A dedicated scope contract delegates access to copies of those payment amounts. The reader signs a permit in their wallet.</p>
              </div>
            </div>
            <p>
              Revocation and expiry limit future reads. Previously disclosed information can survive NFT transfer or revocation. Labels are stored on this device. The access history covers this open panel only.</p>
          </section>

          <section id="goldsky" className="docs-section">
            <h2>Goldsky &amp; reconciliation</h2>
            <p>
              The supplied Goldsky pipeline templates target Sepolia and BSC testnet. They require deployment and delegation to ingest ERC-7984 transfers
              through the <code>zama.decrypted_transfers</code> dataset. Relevant fields include
              token address, sender, recipient, amount handle, decrypted raw amount, delegator
              identity and error reason.
            </p>
            <ul className="docs-list">
              <li>Missing delegation produces nullable amounts, never zero-value payments.</li>
              <li>Refused rows can require explicit historical reprocessing after delegation changes.</li>
              <li>The stream directory reads current state from BSC. Activity covers matched escrow transfers.</li>
              <li>Transfers are classified as funding, withdrawal, refund, unrelated or unmatched.</li>
              <li>Matching uses transaction receipt and reliable event identifiers idempotently.</li>
            </ul>
          </section>

          <section id="security" className="docs-section">
            <h2>Security &amp; release limitations</h2>
            <p>
              The demo stores simulated amounts in browser storage. Its role controls are illustrative. <Link href="/testnet">Open the separate BSC testnet workspace</Link> for wallet transactions. This release is experimental and unaudited. Do not use real funds.
              Production deployment requires independent contract and privacy review, monitoring,
              key rotation, incident response and carefully scoped emergency controls.
            </p>
            <ul className="docs-list">
              <li>Production requirements include signature sessions with nonce replay protection and expiration.</li>
              <li>Server-side authorization on every protected query; no DOM-only hiding.</li>
              <li>Tenant isolation and encryption for restricted offchain financial records.</li>
              <li>No decrypted amounts, wallet secrets or delegate keys in general logs.</li>
              <li>Ciphertext access grants require particular care when stream NFTs transfer.</li>
            </ul>
          </section>

          <section id="contracts" className="docs-section">
            <h2>Contracts &amp; network</h2>
            <div className="docs-contract-table">
              <div><span>Network</span><strong>BNB Smart Chain testnet · 97</strong></div>
              {Object.entries({"Escrow + NFT Next":nextEscrow,"Escrow + NFT V2":v2,"Escrow + NFT V1":legacy,cUSDCMock:"0xbD875FBC6048461f703691793049Da082CeF9e78",USDCMock:"0xF468c93b4F9c5Fc72698d0674B7C5c61ceD124DC"}).map(([name,address])=><div key={name}><span>{name}</span><strong className="mono"><a href={"https://testnet.bscscan.com/address/"+address} target="_blank" rel="noreferrer">{address}</a></strong></div>)}
            </div>
            <p className="docs-disclaimer">
              Streams 1 and 2 use V1. Streams 3 and 4 use V2. From 5 onward, odd stream IDs use Next and even IDs use V2. New streams open on Next. The stream details show the contract and NFT number. Choose the matching escrow for reports. Use test assets only.</p>
          </section>

          <div className="docs-footer-cta">
            <div>
              <h3>Try the guided experience.</h3>
              <p>See the same confidential payment from four perspectives.</p>
            </div>
            <Link href="/demo" className="btn btn-primary">
              Open the demo
              <ArrowUpRight size={16} />
            </Link>
          </div>
        </main>
      </div>
    </div>
  );
}
