"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import {
  DEMO_NOW,
  INITIAL_ACCESS_LOG,
  INITIAL_ACTIVITY,
  INITIAL_GRANTS,
  INITIAL_PAYMENTS,
  INITIAL_STREAMS,
  WALLETS,
  getStreamMetrics,
  getStreamProgress,
  type AccessEvent,
  type ActivityRecord,
  type AuditorGrant,
  type PaymentRecord,
  type Stream,
  type WalletRole,
} from "./data";

type NewStreamInput = {
  recipient: string;
  recipientNickname?: string;
  amount: number;
  start: string;
  end: string;
  cancelable: boolean;
  pausable: boolean;
  transferable: boolean;
};

type GrantInput = {
  auditorName: string;
  auditorAddress: string;
  paymentIds: string[];
  streamIds: string[];
  dateFrom: string;
  dateTo: string;
  expiresAt: string;
};

type ToastMessage = {
  id: number;
  title: string;
  body?: string;
  tone?: "default" | "success" | "warning" | "danger";
};

const defaults = {autoConceal:true, notifications:true, reducedMotion:false};
type Preferences = typeof defaults;
type AppContextValue = {
  preferences: Preferences;
  setPreferences: (next: Preferences) => void;
  hydrated: boolean;
  funds: Funds;
  convert: (delta: number) => boolean;
  role: WalletRole;
  setRole: (role: WalletRole) => void;
  wallet: (typeof WALLETS)[WalletRole];
  connected: boolean;
  connectWallet: () => void;
  disconnectWallet: () => void;
  privacyMode: boolean;
  setPrivacyMode: (value: boolean) => void;
  togglePrivacyMode: () => void;
  balanceRevealed: boolean;
  setBalanceRevealed: (value: boolean) => void;
  decryptedAt: string | null;
  streams: Stream[];
  payments: PaymentRecord[];
  grants: AuditorGrant[];
  accessLog: AccessEvent[];
  activity: ActivityRecord[];
  auditorGranted: boolean;
  setAuditorGranted: (value: boolean) => void;
  createStream: (input: NewStreamInput) => Stream;
  withdrawFromStream: (streamId: string, amount: number) => {
    ok: boolean;
    txHash?: string;
    message: string;
  };
  pauseStream: (streamId: string) => { ok: boolean; message: string };
  resumeStream: (streamId: string) => { ok: boolean; message: string };
  cancelStream: (streamId: string) => { ok: boolean; message: string };
  transferStream: (streamId: string, recipient: string) => { ok: boolean; message: string };
  grantAccess: (input: GrantInput) => AuditorGrant;
  revokeGrant: (grantId: string) => { ok: boolean; message: string };
  auditedPaymentIds: string[];
  auditSummary: { partial: boolean; accessible: number; total: number };
  toasts: ToastMessage[];
  notify: (message: Omit<ToastMessage, "id">) => void;
  dismissToast: (id: number) => void;
};

const STORAGE_KEY = "underflow-demo-state-v1";
const AppContext = createContext<AppContextValue | null>(null);

type Funds = { standard: number; confidential: number };
const initialFunds = { standard: 4200, confidential: 12840.5 };
const round = (n: number) => Math.round(n * 1e6) / 1e6;
type PersistedState = {
  preferences?: Preferences;
  privacyMode?: boolean;
  balances?: Partial<Record<WalletRole, Funds>>;
  role?: WalletRole;
  streams: Stream[];
  payments: PaymentRecord[];
  grants: AuditorGrant[];
  accessLog: AccessEvent[];
  activity: ActivityRecord[];
};

function loadPersistedState(): PersistedState | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as PersistedState;
    if (!Array.isArray(parsed.streams)) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function AppProvider({ children }: { children: ReactNode }) {
  const [preferences, setPreferences] = useState(defaults);
  const [balances, setBalances] = useState<NonNullable<PersistedState["balances"]>>({});
  const [hydrated, setHydrated] = useState(false);
  const [role, setRoleState] = useState<WalletRole>("employee");
  const [connected, setConnected] = useState(true);
  const [privacyMode, setPrivacyMode] = useState(false);
  const [balanceRevealed, setBalanceRevealed] = useState(true);
  const [decryptedAt, setDecryptedAt] = useState<string | null>("2026-12-18T15:42:00.000Z");
  const [streams, setStreams] = useState<Stream[]>(INITIAL_STREAMS);
  const [payments, setPayments] = useState<PaymentRecord[]>(INITIAL_PAYMENTS);
  const [grants, setGrants] = useState<AuditorGrant[]>(INITIAL_GRANTS);
  const [accessLog, setAccessLog] = useState<AccessEvent[]>(INITIAL_ACCESS_LOG);
  const [activity, setActivity] = useState<ActivityRecord[]>(INITIAL_ACTIVITY);
  const [auditorGranted, setAuditorGranted] = useState(false);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  useEffect(() => {
    const persisted = loadPersistedState();
    if (persisted) {
      if (persisted.role && ["employee", "finance", "auditor"].includes(persisted.role)) {
        setRoleState(persisted.role);
      }
      setPreferences({...defaults,...persisted.preferences});
      setPrivacyMode(persisted.privacyMode ?? false);
      setBalances(persisted.balances ?? {});
      setStreams(persisted.streams);
      setPayments(persisted.payments);
      setGrants(persisted.grants);
      setAccessLog(persisted.accessLog);
      setActivity(persisted.activity);
      setAuditorGranted(
        persisted.grants.some(
          (grant) =>
            grant.status === "active" &&
            grant.auditorAddress.toLowerCase() === WALLETS.auditor.address.toLowerCase(),
        ),
      );
    }
    setHydrated(true);
  }, []);

  useEffect(() => {
    if (!hydrated) return;
    try {
      window.localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({ preferences, privacyMode, balances, role, streams, payments, grants, accessLog, activity }),
      );
    } catch {
      // Local persistence is optional for the demo.
    }
  }, [hydrated, preferences, privacyMode, balances, role, streams, payments, grants, accessLog, activity]);

  useEffect(() => {
    document.documentElement.classList.toggle("reduce-motion", preferences.reducedMotion);
    return () => {document.documentElement.classList.remove("reduce-motion")};
  }, [preferences.reducedMotion]);

  useEffect(() => {
    if (!preferences.autoConceal || !connected) return;
    let timer: number;
    const arm = () => {
      window.clearTimeout(timer);
      timer = window.setTimeout(() => {
        setBalanceRevealed(false);
        setPrivacyMode(true);
        setToasts([]);
      }, 300000);
    };
    const events = ["pointerdown", "keydown", "scroll"];
    events.forEach(name => window.addEventListener(name, arm));
    arm();
    return () => {
      events.forEach(name => window.removeEventListener(name, arm));
      window.clearTimeout(timer);
    };
  }, [preferences.autoConceal, connected, role]);

  const notify = useCallback((message: Omit<ToastMessage, "id">) => {
    if (privacyMode || preferences.notifications) message = {...message, body:undefined};
    const id = Date.now() + Math.floor(Math.random() * 1000);
    setToasts((items) => [...items.slice(-2), { id, ...message }]);
    window.setTimeout(() => {
      setToasts((items) => items.filter((item) => item.id !== id));
    }, 4200);
  }, [privacyMode, preferences.notifications]);

  const dismissToast = useCallback((id: number) => {
    setToasts((items) => items.filter((item) => item.id !== id));
  }, []);

  const addAccessEvent = useCallback(
    (event: Omit<AccessEvent, "id" | "timestamp">) => {
      setAccessLog((items) => [
        {
          id: `evt-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
          timestamp: new Date().toISOString(),
          ...event,
        },
        ...items,
      ]);
    },
    [],
  );

  const addActivity = useCallback((record: Omit<ActivityRecord, "id">) => {
    setActivity((items) => [
      {
        id: `act-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
        ...record,
      },
      ...items,
    ]);
  }, []);

  const setRole = useCallback((nextRole: WalletRole) => {
    setToasts([]);
    setRoleState(nextRole);
    setBalanceRevealed(false);
    setDecryptedAt(null);
  }, []);

  const connectWallet = useCallback(() => {
    setConnected(true);
    setBalanceRevealed(false);
    setDecryptedAt(null);
  }, []);

  const disconnectWallet = useCallback(() => {
    setConnected(false);
    setBalanceRevealed(false);
    setDecryptedAt(null);
  }, []);

  const togglePrivacyMode = useCallback(() => {
    setPrivacyMode((value) => !value);
  }, []);

  const funds = balances[role] ?? initialFunds;
  const adjust = useCallback((confidential: number, standard = 0) => {
    setBalances(previous => {
      const account = previous[role] ?? initialFunds;
      return { ...previous, [role]: {
        confidential: round(account.confidential + confidential),
        standard: round(account.standard + standard),
      }};
    });
  }, [role]);

  const convert = useCallback((delta: number) => {
    if (!connected || !Number.isFinite(delta) || !delta || round(delta) !== delta ||
        delta > funds.standard || -delta > funds.confidential) return false;
    adjust(delta, -delta);
    addActivity({ actor: role, title: delta > 0 ? "USDC wrapped" : "cUSDC unwrapped",
      type: delta > 0 ? "token.wrapped" : "token.unwrapped", amount: Math.abs(delta),
      detail: "Demo conversion", timestamp: new Date().toISOString(),
      txHash: "0x" + Array.from(crypto.getRandomValues(new Uint8Array(32)), x => x.toString(16).padStart(2,"0")).join("") });
    return true;
  }, [connected, funds, adjust, addActivity, role]);

  useEffect(() => {
    if (!hydrated) return;
    function tick() {
      const now = Date.now();
      if (streams.some(s => s.status === "scheduled" && Date.parse(s.start) <= now ||
          s.status === "active" && Date.parse(s.end) <= now)) {
        setStreams(rows => rows.map(s => {
          if (s.status !== "scheduled" && s.status !== "active") return s;
          if (Date.parse(s.end) <= now) return {...s, status: "completed"};
          return Date.parse(s.start) <= now ? {...s, status: "active"} : s;
        }));
      }
      if (grants.some(g => g.status === "active" && Date.parse(g.expiresAt) <= now)) {
        setGrants(rows => rows.map(g => g.status === "active" && Date.parse(g.expiresAt) <= now
          ? {...g, status: "expired"} : g));
      }
      const ready = (p: PaymentRecord) => p.status === "pending" && p.id.startsWith("demo-") && now >= Date.parse(p.date) + 3000;
      if (payments.some(ready)) {
        const time = new Date(now).toISOString();
        setPayments(rows => rows.map(p => ready(p) ? {...p, status: "reconciled",
          classification: "recipient_withdrawal", indexedAt: time, reconciledAt: time,
          note: "Simulated settlement", activity: "Matched to demo withdrawal"} : p));
      }
    }
    tick();
    const timer = setInterval(tick, 1000);
    return () => clearInterval(timer);
  }, [hydrated, streams, grants, payments]);

  const createStream = useCallback(
    (input: NewStreamInput): Stream => {
      const sender = WALLETS[role === "finance" ? "finance" : role];
      const id = String(
        Math.max(...streams.map((stream) => Number(stream.id) || 0)) + 1,
      ).padStart(4, "0");
      const nftId = String(
        Math.max(...streams.map((stream) => Number(stream.nftId) || 0)) + 1,
      );
      const txHash = `0x${crypto
        .getRandomValues(new Uint8Array(32))
        .reduce((acc, byte) => acc + byte.toString(16).padStart(2, "0"), "")}`;
      const now = new Date().toISOString();
      const stream: Stream = {
        id,
        nftId,
        direction: "outgoing",
        senderName: sender.name,
        senderAddress: sender.address,
        recipientName: input.recipientNickname || "New recipient",
        recipientAddress: input.recipient,
        originalRecipientAddress: input.recipient,
        token: "cUSDC",
        allocation: input.amount,
        withdrawn: 0,
        start: input.start,
        end: input.end,
        createdAt: now,
        status: new Date(input.start).getTime() > Date.now() ? "scheduled" : "active",
        cancelable: input.cancelable,
        pausable: input.pausable,
        transferable: input.transferable,
        label: "New confidential stream",
        txHash,
        nftContract: "0x91A3D6E0B7C24F581E9A2C4D6F80B1E3A5C7D9F1",
        tokenContract: "0x6C4E8A1F2D7B9053E4A6C8F1B3D5E7A9C2F4B608",
        events: [
          {
            id: `e-${id}-1`,
            label: "Stream created & funded",
            timestamp: now,
            transactionHash: txHash,
          },
          {
            id: `e-${id}-2`,
            label: `Stream NFT #${nftId} minted`,
            timestamp: now,
            transactionHash: txHash,
          },
        ],
      };
      adjust(-input.amount);
      setStreams((items) => [stream, ...items]);
      addActivity({
        type: "stream.created",
        title: "Stream created",
        detail: `Stream #${id} · Funded`,
        timestamp: now,
        streamId: id,
        amount: input.amount,
        token: "cUSDC",
        txHash,
      });
      return stream;
    },
    [addActivity, adjust, role, streams],
  );

  const withdrawFromStream = useCallback(
    (streamId: string, amount: number) => {
      const stream = streams.find((item) => item.id === streamId);
      if (!stream) return { ok: false, message: "Stream not found." };
      const wallet = WALLETS[role];
      if (stream.recipientAddress.toLowerCase() !== wallet.address.toLowerCase()) {
        return { ok: false, message: "Only the current stream owner can withdraw." };
      }
      if (!Number.isFinite(amount) || amount <= 0) {
        return { ok: false, message: "Enter an amount greater than zero." };
      }
      const nowDate = new Date();
      const metrics = getStreamMetrics(stream, nowDate);
      if (round(amount) !== amount || amount > round(metrics.withdrawable)) {
        return { ok: false, message: "Requested amount exceeds confirmed withdrawable balance." };
      }
      const withdrawable = round(Math.min(metrics.withdrawable, amount));
      const now = nowDate.toISOString();
      const txHash = `0x${crypto
        .getRandomValues(new Uint8Array(32))
        .reduce((acc, byte) => acc + byte.toString(16).padStart(2, "0"), "")}`;
      adjust(withdrawable);
      const nextWithdrawn = round(stream.withdrawn + withdrawable);
      setStreams((items) =>
        items.map((item) =>
          item.id === streamId
            ? {
                ...item,
                withdrawn: nextWithdrawn,
                status:
                  nextWithdrawn >= item.allocation &&
                  getStreamProgress(item, nowDate) >= 0.999
                    ? "completed"
                    : item.status,
                events: [
                  ...item.events,
                  {
                    id: `e-${streamId}-w-${Date.now()}`,
                    label: `Withdrawal · ${withdrawable.toLocaleString("en-US", { minimumFractionDigits: 2 })} cUSDC`,
                    timestamp: now,
                    transactionHash: txHash,
                  },
                ],
              }
            : item,
        ),
      );
      setPayments((items) => [
        {
          id: `demo-${Date.now()}`,
          date: now,
          streamId,
          token: "cUSDC",
          tokenContract: stream.tokenContract,
          senderName: stream.senderName,
          senderAddress: stream.senderAddress,
          recipientName: stream.recipientName,
          recipientAddress: stream.recipientAddress,
          amount: withdrawable,
          status: "pending",
          note: "Demo withdrawal recorded. Matching payment events.",
          txHash,
          blockNumber: 68423811,
          logIndex: 4,
          delegatingWallet: "0xD9A3E7C1B5F2846A0D3E9C2B6F8A4D1C7E5B9032",
          indexedAt: null,
          reconciledAt: null,
          classification: "pending",
          activity: "Awaiting Goldsky confidential transfer record",
        },
        ...items,
      ]);
      addActivity({
        type: "withdrawal.completed",
        title: "Withdrawal submitted",
        detail: `Stream #${streamId} · cUSDC settlement`,
        timestamp: now,
        streamId,
        amount: withdrawable,
        token: "cUSDC",
        txHash,
      });
      addAccessEvent({
        actor: wallet.name,
        actorAddress: wallet.address,
        action: "Authorized withdrawal submitted",
        resource: `stream:${streamId}`,
        result: "allowed",
        source: "current stream ownership",
        txHash,
        processingSource: "application",
      });
      return {
        ok: true, txHash,
        message: `${withdrawable.toLocaleString("en-US", { minimumFractionDigits: 2 })} cUSDC credited to the demo wallet.`,
      };
    },
    [addAccessEvent, addActivity, adjust, role, streams],
  );

  const appendStreamEvent = useCallback(
    (streamId: string, label: string, txHash: string, timestamp: string) => {
      setStreams((items) =>
        items.map((item) =>
          item.id === streamId
            ? {
                ...item,
                events: [
                  ...item.events,
                  {
                    id: `e-${streamId}-${Date.now()}`,
                    label,
                    timestamp,
                    transactionHash: txHash,
                  },
                ],
              }
            : item,
        ),
      );
    },
    [],
  );

  const pauseStream = useCallback(
    (streamId: string) => {
      const stream = streams.find((item) => item.id === streamId);
      if (!stream) return { ok: false, message: "Stream not found." };
      if (!stream.pausable) return { ok: false, message: "This stream is non-pausable." };
      if (stream.status !== "active") {
        return { ok: false, message: "Only active streams can be paused." };
      }
      if (stream.senderAddress.toLowerCase() !== WALLETS[role].address.toLowerCase()) {
        return { ok: false, message: "Only the sender can pause this stream." };
      }
      const now = new Date().toISOString();
      const frozenProgress = getStreamProgress(stream, new Date(now));
      const txHash = `0x${crypto
        .getRandomValues(new Uint8Array(32))
        .reduce((acc, byte) => acc + byte.toString(16).padStart(2, "0"), "")}`;
      setStreams((items) =>
        items.map((item) =>
          item.id === streamId
            ? { ...item, status: "paused", pausedAt: now, progressOverride: frozenProgress }
            : item,
        ),
      );
      appendStreamEvent(streamId, "Stream paused by sender", txHash, now);
      addActivity({
        type: "stream.paused",
        title: "Stream paused",
        detail: `Stream #${streamId} · ${stream.label ?? "Confidential stream"}`,
        timestamp: now,
        streamId,
        txHash,
      });
      return { ok: true, message: "Stream paused. Existing earnings remain withdrawable." };
    },
    [addActivity, appendStreamEvent, role, streams],
  );

  const resumeStream = useCallback(
    (streamId: string) => {
      const stream = streams.find((item) => item.id === streamId);
      if (!stream) return { ok: false, message: "Stream not found." };
      if (stream.status !== "paused") return { ok: false, message: "Stream is not paused." };
      if (stream.senderAddress.toLowerCase() !== WALLETS[role].address.toLowerCase()) {
        return { ok: false, message: "Only the sender can resume this stream." };
      }
      const nowDate = new Date();
      const now = nowDate.toISOString();
      const pausedMs = stream.pausedAt
        ? Math.max(0, nowDate.getTime() - new Date(stream.pausedAt).getTime())
        : 0;
      const txHash = `0x${crypto
        .getRandomValues(new Uint8Array(32))
        .reduce((acc, byte) => acc + byte.toString(16).padStart(2, "0"), "")}`;
      setStreams((items) =>
        items.map((item) =>
          item.id === streamId
            ? {
                ...item,
                status: "active",
                pausedAt: undefined,
                progressOverride: undefined,
                pausedTotalMs: (item.pausedTotalMs ?? 0) + Math.max(0, pausedMs),
                end: new Date(new Date(item.end).getTime() + Math.max(0, pausedMs)).toISOString(),
              }
            : item,
        ),
      );
      appendStreamEvent(streamId, "Stream resumed by sender", txHash, now);
      addActivity({
        type: "stream.resumed",
        title: "Stream resumed",
        detail: `Stream #${streamId} · effective end date extended`,
        timestamp: now,
        streamId,
        txHash,
      });
      return { ok: true, message: "Stream resumed. The paused duration was added to the end date." };
    },
    [addActivity, appendStreamEvent, role, streams],
  );

  const cancelStream = useCallback(
    (streamId: string) => {
      const stream = streams.find((item) => item.id === streamId);
      if (!stream) return { ok: false, message: "Stream not found." };
      if (!stream.cancelable) return { ok: false, message: "This stream is non-cancelable." };
      if (!["active", "paused", "scheduled"].includes(stream.status)) {
        return { ok: false, message: "This stream can no longer be cancelled." };
      }
      if (stream.senderAddress.toLowerCase() !== WALLETS[role].address.toLowerCase()) {
        return { ok: false, message: "Only the sender can cancel this stream." };
      }
      const now = new Date().toISOString();
      const nowDate = new Date(now);
      const metrics = getStreamMetrics(stream, nowDate);
      const frozenProgress = getStreamProgress(stream, nowDate);
      const refund = round(metrics.unearned);
      adjust(refund);
      const txHash = `0x${crypto
        .getRandomValues(new Uint8Array(32))
        .reduce((acc, byte) => acc + byte.toString(16).padStart(2, "0"), "")}`;
      setStreams((items) =>
        items.map((item) =>
          item.id === streamId
            ? {
                ...item,
                status: "cancelled",
                progressOverride: frozenProgress,
                pausedAt: undefined,
                events: [
                  ...item.events,
                  {
                    id: `e-${streamId}-c-${Date.now()}`,
                    label: "Stream cancelled by sender",
                    timestamp: now,
                    transactionHash: txHash,
                  },
                  {
                    id: `e-${streamId}-r-${Date.now()}`,
                    label: `Refund processed · ${refund.toLocaleString("en-US", { minimumFractionDigits: 2 })} cUSDC`,
                    timestamp: now,
                    transactionHash: txHash,
                  },
                ],
              }
            : item,
        ),
      );
      addActivity({
        type: "stream.cancelled",
        title: "Stream cancelled",
        detail: `Stream #${streamId} · unearned allocation returned`,
        timestamp: now,
        streamId,
        amount: refund,
        token: "cUSDC",
        txHash,
      });
      return {
        ok: true,
        message: `Stream cancelled. ${refund.toLocaleString("en-US", { minimumFractionDigits: 2 })} cUSDC refunded; earned funds remain claimable.`,
      };
    },
    [addActivity, adjust, role, streams],
  );

  const transferStream = useCallback(
    (streamId: string, recipient: string) => {
      const stream = streams.find((item) => item.id === streamId);
      if (!stream) return { ok: false, message: "Stream not found." };
      if (!stream.transferable) {
        return { ok: false, message: "This stream was created as non-transferable." };
      }
      if (stream.status === "completed" || stream.status === "cancelled") {
        return { ok: false, message: "Completed or cancelled streams cannot be transferred." };
      }
      if (stream.recipientAddress.toLowerCase() !== WALLETS[role].address.toLowerCase()) {
        return { ok: false, message: "Only the current stream owner can transfer it." };
      }
      if (/^0x0{40}$/.test(recipient) || !/^0x[a-fA-F0-9]{40}$/.test(recipient)) {
        return { ok: false, message: "Enter a valid 0x wallet address." };
      }
      if (recipient.toLowerCase() === WALLETS[role].address.toLowerCase()) {
        return { ok: false, message: "Enter a different recipient address." };
      }
      const now = new Date().toISOString();
      const txHash = `0x${crypto
        .getRandomValues(new Uint8Array(32))
        .reduce((acc, byte) => acc + byte.toString(16).padStart(2, "0"), "")}`;
      setStreams((items) =>
        items.map((item) =>
          item.id === streamId
            ? {
                ...item,
                recipientAddress: recipient,
                recipientName: "New owner",
                events: [
                  ...item.events,
                  {
                    id: `e-${streamId}-t-${Date.now()}`,
                    label: "Stream NFT transferred",
                    timestamp: now,
                    transactionHash: txHash,
                  },
                ],
              }
            : item,
        ),
      );
      addActivity({
        type: "stream.transferred",
        title: "Stream NFT transferred",
        detail: `Stream #${streamId} · ownership confirmed`,
        timestamp: now,
        streamId,
        txHash,
      });
      return {
        ok: true,
        message: "Stream transferred. Future withdrawals are restricted to the new owner.",
      };
    },
    [addActivity, adjust, role, streams],
  );

  const grantAccess = useCallback(
    (input: GrantInput): AuditorGrant => {
      const now = new Date().toISOString();
      const txHash = `0x${crypto
        .getRandomValues(new Uint8Array(16))
        .reduce((acc, byte) => acc + byte.toString(16).padStart(2, "0"), "")}`;
      const grant: AuditorGrant = {
        id: `grant-${Date.now()}`,
        auditorName: input.auditorName || "External auditor",
        auditorAddress: input.auditorAddress,
        organization: "Acme Studio",
        paymentIds: input.paymentIds,
        streamIds: input.streamIds,
        token: "cUSDC",
        dateFrom: input.dateFrom,
        dateTo: input.dateTo,
        createdAt: now,
        expiresAt: input.expiresAt,
        status: "active",
        authorizingWallet: WALLETS.finance.address,
        grantTx: txHash,
      };
      setGrants((items) => [grant, ...items]);
      if (
        input.auditorAddress.toLowerCase() === WALLETS.auditor.address.toLowerCase()
      ) {
        setAuditorGranted(true);
      }
      addAccessEvent({
        actor: WALLETS.finance.name,
        actorAddress: WALLETS.finance.address,
        action: "Auditor access granted",
        resource: `grant:${grant.id}`,
        result: "allowed",
        source: "finance authorization",
        txHash,
        processingSource: "application",
      });
      return grant;
    },
    [addAccessEvent],
  );

  const revokeGrant = useCallback(
    (grantId: string) => {
      const grant = grants.find((item) => item.id === grantId);
      if (!grant) return { ok: false, message: "Grant not found." };
      if (grant.status !== "active") return { ok: false, message: "Grant is not active." };
      const now = new Date().toISOString();
      setGrants((items) =>
        items.map((item) =>
          item.id === grantId
            ? { ...item, status: "revoked", revokedAt: now }
            : item,
        ),
      );
      if (grant.auditorAddress.toLowerCase() === WALLETS.auditor.address.toLowerCase()) {
        const remainingActive = grants.some(
          (item) =>
            item.id !== grantId &&
            item.status === "active" &&
            item.auditorAddress.toLowerCase() === WALLETS.auditor.address.toLowerCase(),
        );
        if (!remainingActive) {
          setAuditorGranted(false);
        }
      }
      addAccessEvent({
        actor: WALLETS.finance.name,
        actorAddress: WALLETS.finance.address,
        action: "Auditor access revoked",
        resource: `grant:${grantId}`,
        result: "allowed",
        source: "finance authorization",
        processingSource: "application",
      });
      return {
        ok: true,
        message: "Access revoked immediately. Future protected requests are blocked.",
      };
    },
    [addAccessEvent, grants],
  );

  const auditedPaymentIds = useMemo(() => {
    if (!auditorGranted) return [];
    const active = grants.filter(
      (grant) =>
        grant.status === "active" &&
        grant.auditorAddress.toLowerCase() === WALLETS.auditor.address.toLowerCase(),
    );
    return payments.filter(p => p.status === "reconciled" && active.some(g =>
      g.paymentIds.includes(p.id) && g.streamIds.includes(p.streamId) &&
      g.token === p.token && g.dateFrom <= p.date.slice(0,10) && g.dateTo >= p.date.slice(0,10)
    )).map(p => p.id);
  }, [auditorGranted, grants, payments]);

  const auditSummary = useMemo(() => {
    const accessible = payments.filter(
      (payment) => payment.status === "reconciled" && auditedPaymentIds.includes(payment.id),
    ).length;
    return {
      accessible,
      total: payments.length,
      partial: accessible < payments.length,
    };
  }, [auditedPaymentIds, payments]);

  const value = useMemo<AppContextValue>(
    () => ({
      hydrated, preferences, setPreferences, funds, convert,
      role,
      setRole,
      wallet: WALLETS[role],
      connected,
      connectWallet,
      disconnectWallet,
      privacyMode,
      setPrivacyMode,
      togglePrivacyMode,
      balanceRevealed,
      setBalanceRevealed,
      decryptedAt,
      streams,
      payments,
      grants,
      accessLog,
      activity: activity.filter(item => item.streamId
        ? streams.some(s => s.id === item.streamId && [s.senderAddress,s.recipientAddress].some(a =>
            a.toLowerCase() === WALLETS[role].address.toLowerCase()))
        : (item.actor ?? "employee") === role),
      auditorGranted: auditorGranted && grants.some(g => g.status === "active" && g.auditorAddress.toLowerCase() === WALLETS.auditor.address.toLowerCase()),
      setAuditorGranted,
      createStream,
      withdrawFromStream,
      pauseStream,
      resumeStream,
      cancelStream,
      transferStream,
      grantAccess,
      revokeGrant,
      auditedPaymentIds,
      auditSummary,
      toasts,
      notify,
      dismissToast,
    }),
    [
      preferences, funds, convert, accessLog,
      activity,
      auditSummary,
      auditedPaymentIds,
      auditorGranted,
      balanceRevealed,
      cancelStream,
      connected,
      connectWallet,
      createStream,
      decryptedAt,
      disconnectWallet,
      dismissToast,
      grantAccess,
      grants,
      hydrated,
      notify,
      pauseStream,
      payments,
      privacyMode,
      resumeStream,
      revokeGrant,
      role,
      setRole,
      streams,
      toasts,
      transferStream,
      togglePrivacyMode,
      withdrawFromStream,
    ],
  );

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useApp() {
  const context = useContext(AppContext);
  if (!context) throw new Error("useApp must be used inside AppProvider");
  return context;
}
