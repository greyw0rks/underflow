"use client";
import { Coins, Settings, Users, Wallet } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState, useId, type ReactElement } from "react";
import {
  injected,
  disconnected,
  endTeamSession,
  isRemote,
  preference,
} from "@/lib/wallet";
import "./wallet-choice.css";
import { chooseWallet, selectedWallet } from "@/lib/providers";
const links = [
  "Overview",
  "Streams",
  "Launch",
  "Insights",
  "Activity",
  "Team",
  "Assets",
  "Settings",
];
export default function LiveNav() {
  const path = usePathname();
  useEffect(() => {
    const p = injected();
    const reset = () => {
      void endTeamSession().catch(() => {});
    };
    const gone = () => {
      reset();
      if (isRemote()) {
        preference("underflow:connector", "");
        location.reload();
      }
    };
    p?.on?.("accountsChanged", reset);
    p?.on?.("chainChanged", reset);
    p?.on?.("disconnect", gone);
    return () => {
      p?.removeListener?.("accountsChanged", reset);
      p?.removeListener?.("chainChanged", reset);
      p?.removeListener?.("disconnect", gone);
    };
  }, []);
  return (
    <nav aria-label="Live workspace">
      {links.map((name, i) => {
        const href = i ? "/app/" + name.toLowerCase() : "/app";
        return (
          <Link
            title={name}
            aria-label={name}
            key={name}
            href={href}
            aria-current={
              path === href ||
              ((i === 1 || i === 2) && path.startsWith(href + "/"))
                ? "page"
                : undefined
            }
          >
            {name === "Team" ? (
              <>
                <Users />
                Team
              </>
            ) : name === "Assets" ? (
              <Coins />
            ) : name === "Settings" ? (
              <Settings />
            ) : (
              name
            )}
          </Link>
        );
      })}
    </nav>
  );
}

export function WalletChoice({
  connected,
  busy,
  children,
}: {
  connected: boolean;
  busy: boolean;
  children: ReactElement<{ onClick: () => void }>;
}) {
  const heading = useId();
  const [chosen, setChosen] = useState("");
  useEffect(() => setChosen(selectedWallet() || ""), []);
  const dialog = useRef<HTMLDialogElement>(null);
  const controller = useRef<AbortController | undefined>(undefined);
  const [qr, show] = useState<{ uri: string; src: string }>(),
    [status, say] = useState(""),
    [waiting, wait] = useState(false);
  useEffect(() => () => controller.current?.abort(), []);
  function close() {
    controller.current?.abort();
    show(undefined);
    wait(false);
    say("");
    dialog.current?.close();
  }
  async function connect() {
    const current = new AbortController();
    controller.current = current;
    wait(true);
    say("Preparing a secure pairing…");
    try {
      const { pair } = await import("@/lib/pairing");
      await pair((uri, src) => {
        show({ uri, src });
        say("Scan in a wallet that supports BSC testnet.");
      }, current.signal);
      if (current.signal.aborted) return;
      preference("underflow:connector", "wc");
      disconnected(false);
      location.reload();
    } catch {
      if (!current.signal.aborted) {
        say("Pairing failed. Check BSC testnet support and retry.");
        show(undefined);
        wait(false);
      }
    }
  }
  if (connected) return children;
  return (
    <>
      <button disabled={busy} onClick={() => dialog.current?.showModal()}>
        <Wallet />
        Connect wallet
      </button>
      <dialog
        ref={dialog}
        className="wallet-choice"
        aria-labelledby={heading}
        onCancel={close}
      >
        <h2 id={heading}>Connect a wallet</h2>
        <p>BSC testnet · Chain 97</p>
        {!waiting && (
          <div className="wc-options">
            <button
              onClick={() => {
                if (isRemote()) {
                  preference("underflow:connector", "");
                  disconnected(false);
                  location.reload();
                  return;
                }
                close();
                children.props.onClick();
              }}
            >
              {chosen || "Browser wallet"}
            </button>
            {chosen && (
              <button
                onClick={() => {
                  chooseWallet("");
                  location.reload();
                }}
              >
                Reset wallet selection
              </button>
            )}
            <button
              disabled={!process.env.NEXT_PUBLIC_WALLETCONNECT_PROJECT_ID}
              onClick={connect}
            >
              WalletConnect
            </button>
            {!process.env.NEXT_PUBLIC_WALLETCONNECT_PROJECT_ID && (
              <small>
                Mobile pairing is awaiting a project ID. Use a browser wallet
                for now.
              </small>
            )}
          </div>
        )}
        <p role="status">{status}</p>
        {qr && (
          <>
            <img
              width="240"
              height="240"
              src={qr.src}
              alt="WalletConnect pairing QR code"
            />
            <a href={qr.uri}>Open wallet on this device</a>
          </>
        )}
        <button className="wc-close" onClick={close}>
          Cancel
        </button>
      </dialog>
    </>
  );
}
