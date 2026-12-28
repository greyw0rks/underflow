import { EthereumProvider } from "@walletconnect/ethereum-provider";
import QRCode from "qrcode";

let instance: ReturnType<typeof EthereumProvider.init> | undefined;
export function remote() {
  const projectId = process.env.NEXT_PUBLIC_WALLETCONNECT_PROJECT_ID;
  if (!projectId || !/^[a-f0-9]{32}$/i.test(projectId))
    throw Error("Pairing is not configured.");
  return (instance ??= EthereumProvider.init({
    projectId,
    chains: [97],
    showQrModal: false,
    methods: ["eth_sendTransaction", "personal_sign", "eth_signTypedData_v4"],
    events: ["accountsChanged", "chainChanged"],
    rpcMap: { 97: "https://bsc-testnet-rpc.publicnode.com" },
    metadata: {
      name: "Underflow",
      description: "BSC testnet streams",
      url: location.origin,
      icons: [location.origin + "/icon.svg"],
    },
  }).catch((e) => {
    instance = undefined;
    throw e;
  }));
}
export async function pair(
  show: (uri: string, src: string) => void,
  signal: AbortSignal,
) {
  const provider = await remote();
  if (signal.aborted) return;
  const display = (uri: string) => {
    if (!uri.startsWith("wc:")) return;
    void QRCode.toDataURL(uri, { margin: 3, width: 320 }).then((src) => {
      if (!signal.aborted) show(uri, src);
    });
  };
  provider.on("display_uri", display);
  try {
    if (!provider.session) await provider.connect();
    if (
      signal.aborted ||
      !provider.accounts.length ||
      Number(provider.chainId) !== 97
    ) {
      if (provider.session) await provider.disconnect();
      throw Error("BSC testnet required.");
    }
  } finally {
    provider.removeListener("display_uri", display);
  }
}
