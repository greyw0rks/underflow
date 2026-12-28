"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState, type ReactNode } from "react";
import {
  Activity,
  ArrowLeftRight,
  ArrowUpRight,
  Check,
  ChevronDown,
  CircleDollarSign,
  Copy,
  Eye,
  EyeOff,
  Gauge,
  LockKeyhole,
  LogOut,
  Plus,
  Settings,
  ShieldCheck,
  Wallet,
} from "lucide-react";
import { UnderflowLogo } from "@/components/brand/UnderflowLogo";
import { useApp } from "@/lib/app-context";
import { WALLETS, type WalletRole } from "@/lib/data";
import { cn, shortAddress } from "@/lib/format";
import { ToastRegion } from "./ToastRegion";

const NAV_ITEMS = [
  { href: "/app/demo", label: "Overview", icon: Gauge },
  { href: "/app/demo/streams", label: "Streams", icon: ArrowLeftRight },
  { href: "/app/demo/insights", label: "Insights", icon: CircleDollarSign },
  { href: "/app/demo/activity", label: "Activity", icon: Activity },
];

const ROLE_ORDER: WalletRole[] = ["employee", "finance", "auditor"];

function getPageTitle(pathname: string) {
  if (pathname === "/app/demo") return "Overview";
  if (pathname === "/app/demo/streams") return "Streams";
  if (pathname === "/app/demo/streams/new") return "Create stream";
  if (pathname.startsWith("/app/demo/streams/")) return "Stream details";
  if (pathname === "/app/demo/insights") return "Insights";
  if (pathname === "/app/demo/activity") return "Activity";
  if (pathname === "/app/demo/assets") return "Assets";
  if (pathname === "/app/demo/settings") return "Settings";
  return "UNDERFLOW";
}

export function AppShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const {
    role,
    setRole,
    wallet,
    connected,
    connectWallet,
    disconnectWallet,
    privacyMode,
    togglePrivacyMode,
    toasts,
  } = useApp();
  const [walletMenuOpen, setWalletMenuOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);
  const pageTitle = getPageTitle(pathname);
  const isActive = (href: string) =>
    href === "/app/demo" ? pathname === "/app/demo" : pathname === href || pathname.startsWith(`${href}/`);

  useEffect(() => {
    const onPointerDown = (event: PointerEvent) => {
      if (menuRef.current && !menuRef.current.contains(event.target as Node)) {
        setWalletMenuOpen(false);
      }
    };
    document.addEventListener("pointerdown", onPointerDown);
    return () => document.removeEventListener("pointerdown", onPointerDown);
  }, []);

  useEffect(() => {
    setWalletMenuOpen(false);
  }, [pathname]);

  const copyAddress = async () => {
    try {
      await navigator.clipboard.writeText(wallet.address);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
    } catch {
      setCopied(false);
    }
  };

  return (
    <div className="app-root">
      <div className="app-backdrop-grid" aria-hidden="true" />

      <header className="app-topbar">
        <div className="app-topbar-left">
          <Link prefetch={false} href="/" className="app-brand" aria-label="UNDERFLOW home">
            <UnderflowLogo variant="light" size="sm" />
          </Link>
          <span className="app-topbar-divider" />
          <span className="app-page-context">{pageTitle}</span>
        </div>

        <nav className="app-capsule" aria-label="Application navigation">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = isActive(item.href);
            return (
              <Link prefetch={false}
                key={item.href}
                href={item.href}
                className={cn("app-capsule-item", active && "is-active")}
                aria-current={active ? "page" : undefined}
              >
                <Icon size={15} strokeWidth={2} />
                <span>{item.label}</span>
              </Link>
            );
          })}
        </nav>

        <div className="app-topbar-right">
          <Link prefetch={false} href="/app" title="Open live dashboard" className="app-network-chip">
            <i className="dot dot-lime" />
            Demo · Go live ↗
          </Link>
          <button
            type="button"
            className={cn("app-icon-btn", privacyMode && "is-active")}
            onClick={togglePrivacyMode}
            aria-label={privacyMode ? "Show sensitive values" : "Mask sensitive values"}
            title={privacyMode ? "Show sensitive values" : "Mask sensitive values"}
          >
            {privacyMode ? <EyeOff size={17} /> : <Eye size={17} />}
          </button>
          <Link prefetch={false}
            href="/app/demo/settings"
            className="app-icon-btn"
            aria-label="Settings"
            title="Settings"
          >
            <Settings size={17} />
          </Link>
          <Link prefetch={false} href="/app/demo/streams/new" className="btn btn-primary btn-sm app-create-btn">
            <Plus size={15} />
            Create stream
          </Link>

          <div className="wallet-menu-wrap" ref={menuRef}>
            <button
              type="button"
              className="wallet-trigger"
              onClick={() => setWalletMenuOpen((value) => !value)}
              aria-expanded={walletMenuOpen}
              aria-haspopup="menu"
            >
              <span className="wallet-avatar">{wallet.name.charAt(0)}</span>
              <span className="wallet-trigger-copy">
                <strong>{connected ? wallet.walletLabel : "Not connected"}</strong>
                <small className="mono">
                  {connected ? shortAddress(wallet.address) : "Connect wallet"}
                </small>
              </span>
              <ChevronDown size={14} />
            </button>

            {walletMenuOpen && (
              <div className="wallet-menu" role="menu">
                <div className="wallet-menu-head">
                  <span className="micro-label">Connected wallet</span>
                  <strong>{connected ? wallet.name : "Disconnected"}</strong>
                  {connected && (
                    <button type="button" className="wallet-copy-row" onClick={copyAddress}>
                      <span className="mono">{shortAddress(wallet.address, 8, 6)}</span>
                      {copied ? <Check size={14} /> : <Copy size={14} />}
                    </button>
                  )}
                </div>

                {connected ? (
                  <>
                    <div className="wallet-menu-section">
                      <span className="micro-label">Demo perspective</span>
                      {ROLE_ORDER.map((roleId) => {
                        const identity = WALLETS[roleId];
                        return (
                          <button
                            key={roleId}
                            type="button"
                            className={cn("wallet-role-option", role === roleId && "is-active")}
                            onClick={() => {
                              setRole(roleId);
                              setWalletMenuOpen(false);
                            }}
                          >
                            <span className="wallet-avatar wallet-avatar-sm">
                              {identity.name.charAt(0)}
                            </span>
                            <span>
                              <strong>{identity.name}</strong>
                              <small>{identity.context}</small>
                            </span>
                            {role === roleId && <Check size={15} />}
                          </button>
                        );
                      })}
                    </div>

                    <div className="wallet-menu-links">
                      <Link prefetch={false} href="/app/demo/assets" onClick={() => setWalletMenuOpen(false)}>
                        <LockKeyhole size={14} />
                        Confidential tokens
                      </Link>
                      <Link prefetch={false} href="/app/demo/settings" onClick={() => setWalletMenuOpen(false)}>
                        <Settings size={14} />
                        Wallet & privacy settings
                      </Link>
                      <a
                        href={`https://testnet.bscscan.com/address/${wallet.address}`}
                        target="_blank"
                        rel="noreferrer"
                      >
                        <ArrowUpRight size={14} />
                        View on BscScan
                      </a>
                    </div>

                    <button
                      type="button"
                      className="wallet-disconnect"
                      onClick={() => {
                        disconnectWallet();
                        setWalletMenuOpen(false);
                      }}
                    >
                      <LogOut size={14} />
                      Disconnect wallet
                    </button>
                  </>
                ) : (
                  <button
                    type="button"
                    className="btn btn-primary btn-full"
                    onClick={() => {
                      connectWallet();
                      setWalletMenuOpen(false);
                    }}
                  >
                    <Wallet size={15} />
                    Connect demo wallet
                  </button>
                )}
              </div>
            )}
          </div>
        </div>
      </header>

      <nav className="app-mobile-capsule" aria-label="Mobile application navigation">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const active = isActive(item.href);
          return (
            <Link prefetch={false}
              key={item.href}
              href={item.href}
              className={cn("app-mobile-capsule-item", active && "is-active")}
              aria-current={active ? "page" : undefined}
            >
              <Icon size={14} strokeWidth={2} />
              <span>{item.label}</span>
            </Link>
          );
        })}
      </nav>

      {!connected && (
        <div className="app-disconnected-banner" role="status">
          <LockKeyhole size={15} />
          <span>Connect a wallet to refresh confidential balances and sign transactions.</span>
          <button type="button" className="btn btn-primary btn-sm" onClick={connectWallet}>
            <Wallet size={14} />
            Connect wallet
          </button>
        </div>
      )}

      {pathname === "/app/demo/insights" && role === "auditor" && (
        <div className="app-auditor-ribbon">
          <ShieldCheck size={14} />
          You are viewing Insights as an external auditor. Reporting access only.
        </div>
      )}

      <main className={cn("app-main", pathname === "/app/demo/insights" && "app-main-insights")}>
        <div key={role} className="app-main-inner">{connected && children}</div>
      </main>

      <ToastRegion />
    </div>
  );
}
