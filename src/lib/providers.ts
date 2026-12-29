import type { EIP1193Provider } from "viem";
export type BrowserWallet = {
  name: string;
  rdns: string;
  provider: EIP1193Provider;
};
const known = new Map<EIP1193Provider, BrowserWallet>();
const key = "underflow:browser-wallet";
let listening = false;
export function discover() {
  if (!listening) {
    listening = true;
    window.addEventListener("eip6963:announceProvider", (event) => {
      const { info, provider } = (event as CustomEvent).detail ?? {};
      if (
        typeof provider?.request !== "function" ||
        typeof info?.name !== "string" ||
        typeof info.rdns !== "string" ||
        !/^[-.a-z0-9]{1,120}$/i.test(info.rdns) ||
        known.has(provider)
      )
        return;
      known.set(provider, {
        provider,
        rdns: info.rdns,
        name: info.name.slice(0, 60),
      });
    });
  }
  window.dispatchEvent(new Event("eip6963:requestProvider"));
  return Array.from(known.values());
}
export function selectedWallet() {
  try {
    return sessionStorage.getItem(key);
  } catch {
    return null;
  }
}
export function chooseWallet(rdns: string) {
  try {
    if (rdns) sessionStorage.setItem(key, rdns);
    else sessionStorage.removeItem(key);
    return true;
  } catch {
    return false;
  }
}
export function browserWallet() {
  const selection = selectedWallet();
  if (!selection)
    return (window as Window & { ethereum?: EIP1193Provider }).ethereum;
  const matches = discover().filter((w) => w.rdns === selection);
  return matches.length === 1 ? matches[0].provider : undefined;
}
