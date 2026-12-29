"use client";
import { useEffect, useState, useRef } from "react";
import { getAddress, type EIP1193Provider } from "viem";
import { discover, chooseWallet, type BrowserWallet } from "@/lib/providers";
import {
  atomicSupport,
  deadline,
  explanations,
  compareTestnets,
} from "@/lib/atomicSupport";
import {
  disconnected,
  endTeamSession,
  injected,
  isRemote,
  preference,
} from "@/lib/wallet";

export function WalletCheck({ connected }: { connected: boolean }) {
  const [wallets, setWallets] = useState<BrowserWallet[]>([]);
  const [choice, select] = useState("");
  const [result, say] = useState("");
  const [busy, wait] = useState(false);
  const [usable, allow] = useState(false);
  const [needsAccess, prompt] = useState(false);
  const epoch = useRef(0);
  const selected = wallets.find((w) => w.rdns === choice);
  function clear() {
    epoch.current++;
    allow(false);
    prompt(false);
    say("");
    wait(false);
  }
  function scan() {
    const providers = discover();
    const current = injected();
    if (current && !providers.some((w) => w.provider === current))
      providers.push({
        name: isRemote() ? "WalletConnect" : "Browser default",
        rdns: "",
        provider: current,
      });
    setWallets(providers);
    return providers;
  }
  useEffect(() => {
    const list = scan();
    select(
      list.find((w) => w.provider === injected())?.rdns ?? list[0]?.rdns ?? "",
    );
    const refresh = () => {
      const entries = scan();
      select((old) =>
        entries.some((w) => w.rdns === old) ? old : (entries[0]?.rdns ?? ""),
      );
    };
    const timer = setTimeout(refresh, 1200);
    return () => {
      clearTimeout(timer);
      epoch.current++;
    };
  }, []);
  useEffect(() => {
    const p = selected?.provider;
    const reset = () => {
      clear();
      say("Wallet changed. Check again.");
    };
    p?.on?.("accountsChanged", reset);
    p?.on?.("chainChanged", reset);
    return () => {
      p?.removeListener?.("accountsChanged", reset);
      p?.removeListener?.("chainChanged", reset);
    };
  }, [selected?.provider]);
  async function check(p: EIP1193Provider, connect = false) {
    clear();
    const version = epoch.current;
    wait(true);
    say(
      connect
        ? "Approve access to a test account in the wallet."
        : "Checking BSC testnet support…",
    );
    try {
      const addresses = await deadline(
        p.request({ method: connect ? "eth_requestAccounts" : "eth_accounts" }),
        connect ? 90000 : 12000,
      );
      if (version !== epoch.current) return;
      if (!addresses?.length) {
        prompt(true);
        say("No account is connected. Use a test-only wallet.");
        return;
      }
      const address = getAddress(addresses[0]);
      const status = await atomicSupport(address, (params) =>
        p.request({ method: "wallet_getCapabilities", params }),
      );
      if (version !== epoch.current) return;
      const comparison =
        status.state === "unknown" && selected?.rdns === "com.okex.wallet"
          ? await compareTestnets(() =>
              p.request({
                method: "wallet_getCapabilities",
                params: [address, ["0x61", "0xaa36a7"]],
              }),
            )
          : "";
      const chain = await deadline(p.request({ method: "eth_chainId" })).catch(
        () => undefined,
      );
      if (version !== epoch.current) return;
      const active = Number(chain) === 97;
      allow(active);
      say(
        explanations[status.state] +
          (status.detail ? " " + status.detail : "") +
          (comparison ? " " + comparison : "") +
          (status.error ? " RPC " + status.error + "." : "") +
          (active
            ? " Active chain 97."
            : " Switch to BSC testnet in the wallet and check again."),
      );
    } catch (e) {
      if (version !== epoch.current) return;
      const code = (e as { code?: number | string })?.code;
      say(
        code === "timeout"
          ? "Wallet timed out. Unlock it and retry."
          : "Account access unavailable." +
              (typeof code === "number" ? " RPC " + code + "." : ""),
      );
      prompt(!connect);
    } finally {
      if (version === epoch.current) wait(false);
    }
  }
  function useWallet() {
    if (!selected || !chooseWallet(selected.rdns)) {
      say("Wallet selection requires tab storage.");
      return;
    }
    preference("underflow:connector", "");
    disconnected(false);
    void endTeamSession()
      .catch(() => {})
      .finally(() => location.reload());
  }
  return (
    <div className="pay-list">
      <h2>Wallet compatibility</h2>
      <p>
        Check atomic payments on BSC testnet before funding. No signatures,
        transfers or account upgrades.
      </p>
      {wallets.length ? (
        <>
          <label>
            Wallet to check
            <select
              value={choice}
              disabled={busy}
              onChange={(e) => {
                clear();
                select(e.target.value);
              }}
            >
              {wallets.map((w, i) => (
                <option key={i} value={w.rdns}>
                  {w.name}
                  {w.rdns ? " · " + w.rdns : ""}
                </option>
              ))}
            </select>
          </label>
          {selected && wallets.filter((w) => w.rdns === choice).length === 1 ? (
            <>
              <button
                type="button"
                className="btn"
                disabled={busy}
                onClick={() => void check(selected.provider)}
              >
                Check wallet
              </button>
              {needsAccess && (
                <button
                  type="button"
                  className="btn btn-primary"
                  disabled={busy}
                  onClick={() => void check(selected.provider, true)}
                >
                  Connect {selected.name} for check
                </button>
              )}
              {usable && !connected && selected.rdns && (
                <button className="btn" type="button" onClick={useWallet}>
                  Use {selected.name} and reload
                </button>
              )}
              {usable && connected && selected.provider !== injected() && (
                <p>
                  Disconnect the current wallet before switching. Save receipts
                  first.
                </p>
              )}
            </>
          ) : (
            <p>Wallet identity is ambiguous. Enable one provider at a time.</p>
          )}
        </>
      ) : (
        <p>No browser wallet detected.</p>
      )}
      <p role="status">{result}</p>
    </div>
  );
}
