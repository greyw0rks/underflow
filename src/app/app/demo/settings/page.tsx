"use client";


import Link from "next/link";
import {
  Bell,
  Check,
  Clock,
  Eye,
  EyeOff,
  KeyRound,
  LogOut,
  Palette,
  RefreshCw,
  ShieldCheck,
  Wallet,
} from "lucide-react";
import { useApp } from "@/lib/app-context";
import { cn, shortAddress } from "@/lib/format";

export default function SettingsPage() {
  const {
    role,
    wallet,
    connected,
    disconnectWallet,
    connectWallet,
    privacyMode,
    togglePrivacyMode,
    preferences, setPreferences,
  } = useApp();
  const {autoConceal, reducedMotion, notifications} = preferences;

  return (
    <div className="settings-page">
      <div className="page-heading-row">
        <div>
          <p className="micro-label">Preferences &amp; privacy</p>
          <h1>Your wallet. Your visibility.</h1>
          <p className="page-subtitle">
            Control local display preferences, privacy masking and connected wallet state.
          </p>
        </div>
      </div>

      <div className="settings-layout">
        <div className="settings-main">
          <section className="settings-card sculpted-panel no-notch">
            <div className="settings-card-head">
              <span className="settings-card-icon"><Wallet size={18} /></span>
              <div>
                <p className="micro-label">Wallet</p>
                <h2>Connected identity</h2>
              </div>
            </div>
            <div className="settings-wallet-block">
              <span className="settings-wallet-avatar">{wallet.name.charAt(0)}</span>
              <div>
                <strong>{connected ? wallet.name : "No wallet connected"}</strong>
                <span>{connected ? wallet.context : "Connect a wallet to continue"}</span>
                {connected && <code>{wallet.address}</code>}
              </div>
              {connected ? (
                <button type="button" className="btn btn-dark-outline btn-sm" onClick={disconnectWallet}>
                  <LogOut size={14} />
                  Disconnect
                </button>
              ) : (
                <button type="button" className="btn btn-primary btn-sm" onClick={connectWallet}>
                  <Wallet size={14} />
                  Connect
                </button>
              )}
            </div>
            <div className="settings-row-list">
              <div className="settings-row">
                <div>
                  <strong>Demo wallet session</strong>
                  <span>Switch between sample identities without signing</span>
                </div>
                <span className="settings-status is-active"><Check size={12} /> Active</span>
              </div>
              <div className="settings-row">
                <div>
                  <strong>Network</strong>
                  <span>BSC testnet simulation · Chain ID 97</span>
                </div>
                <span className="settings-status is-active"><i className="dot dot-lime" /> Simulated</span>
              </div>
            </div>
          </section>

          <section className="settings-card sculpted-panel no-notch">
            <div className="settings-card-head">
              <span className="settings-card-icon"><Palette size={18} /></span>
              <div>
                <p className="micro-label">Appearance</p>
                <h2>Display preferences</h2>
              </div>
            </div>
            <div className="settings-row-list">
              <div className="settings-row">
                <div><strong>Transaction timestamps</strong><span>Recorded and displayed in UTC</span></div>
                <Clock size={18} />
              </div>
              <div className="settings-row">
                <div>
                  <strong>Reduced motion</strong>
                  <span>Reduce transitions and decorative animation</span>
                </div>
                <button
                  type="button"
                  className={cn("toggle-switch", reducedMotion && "is-on")}
                  role="switch"
                  aria-checked={reducedMotion}
                  onClick={() => setPreferences({...preferences, reducedMotion: !reducedMotion})}
                >
                  <span />
                </button>
              </div>
            </div>
          </section>

          <section className="settings-card sculpted-panel no-notch">
            <div className="settings-card-head">
              <span className="settings-card-icon"><ShieldCheck size={18} /></span>
              <div>
                <p className="micro-label">Privacy</p>
                <h2>Financial visibility</h2>
              </div>
            </div>
            <div className="settings-row-list">
              <div className="settings-row">
                <div>
                  <strong>Global privacy masking</strong>
                  <span>Immediately conceal sensitive values throughout the application</span>
                </div>
                <button
                  type="button"
                  className={cn("toggle-switch", privacyMode && "is-on")}
                  role="switch"
                  aria-checked={privacyMode}
                  onClick={togglePrivacyMode}
                >
                  <span />
                </button>
              </div>
              <div className="settings-row">
                <div>
                  <strong>Auto-conceal after inactivity</strong>
                  <span>Clear revealed values from the interface after 5 minutes</span>
                </div>
                <button
                  type="button"
                  className={cn("toggle-switch", autoConceal && "is-on")}
                  role="switch"
                  aria-checked={autoConceal}
                  onClick={() => setPreferences({...preferences, autoConceal: !autoConceal})}
                >
                  <span />
                </button>
              </div>
              <div className="settings-row">
                <div>
                  <strong>Hide financial amounts in notifications</strong>
                  <span>Transactional notifications show status without amounts</span>
                </div>
                <button
                  type="button"
                  className={cn("toggle-switch", notifications && "is-on")}
                  role="switch"
                  aria-checked={notifications}
                  onClick={() => setPreferences({...preferences, notifications: !notifications})}
                >
                  <span />
                </button>
              </div>
            </div>
            <div className="settings-disclosure">
              <EyeOff size={16} />
              <p>
                Masking hides displayed balances. Demo records remain in this browser’s local storage. Use fictional information only.
              </p>
            </div>
          </section>
        </div>

        <aside className="settings-side">
          <section className="settings-side-card graphite-card">
            <p className="micro-label">Active reporting permissions</p>
            <h3>Who can see your data?</h3>
            <div className="settings-permission-list">
              <div>
                <span className="settings-permission-icon"><ShieldCheck size={15} /></span>
                <div>
                  <strong>Acme Studio — Finance</strong>
                  <span>Protocol delegation for authorized payments</span>
                </div>
              </div>
              <div>
                <span className="settings-permission-icon"><Eye size={15} /></span>
                <div>
                  <strong>Scoped auditor grants</strong>
                  <span>Managed inside UNDERFLOW Insights</span>
                </div>
              </div>
              <div>
                <span className="settings-permission-icon"><KeyRound size={15} /></span>
                <div>
                  <strong>Your wallet</strong>
                  <span>Full access to your personal stream entitlements</span>
                </div>
              </div>
            </div>
            <Link href="/app/demo/insights" className="btn btn-primary btn-sm btn-full">
              Manage access
            </Link>
          </section>

          <section className="settings-side-card graphite-card">
            <p className="micro-label">Security</p>
            <h3>Session &amp; limits</h3>
            <div className="settings-security-facts">
              <div><span>Demo records</span><strong>Browser storage</strong></div>
              <div><span>Account change</span><strong>Clears state</strong></div>
              <div><span>Delegate key</span><strong>Never in browser</strong></div>
              <div><span>Audit status</span><strong>Experimental · unaudited</strong></div>
            </div>
            <div className="settings-anchor-links">
              <Link href="/docs#privacy">Privacy model <span>↗</span></Link>
              <Link href="/docs#security">Security limitations <span>↗</span></Link>
              <Link href="/testnet">BSC testnet workspace <span>↗</span></Link>
              <Link href="/demo">Guided demo <span>↗</span></Link>
            </div>
          </section>

          <section className="settings-side-card settings-session-card">
            <Clock size={18} />
            <div>
              <strong>Current session</strong>
              <span>Simulated wallet · no signature required</span>
            </div>
          </section>
        </aside>
      </div>
    </div>
  );
}
