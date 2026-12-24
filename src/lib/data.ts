export type WalletRole = "employee" | "finance" | "auditor";

export type WalletIdentity = {
  role: WalletRole;
  name: string;
  walletLabel: string;
  address: string;
  context: string;
};

export type StreamStatus =
  | "active"
  | "paused"
  | "scheduled"
  | "completed"
  | "cancelled";

export type Direction = "incoming" | "outgoing";

export type StreamEvent = {
  id: string;
  label: string;
  timestamp: string;
  transactionHash?: string;
};

export type Stream = {
  id: string;
  nftId: string;
  direction: Direction;
  senderName: string;
  senderAddress: string;
  recipientName: string;
  recipientAddress: string;
  originalRecipientAddress?: string;
  token: "cUSDC";
  allocation: number;
  withdrawn: number;
  start: string;
  end: string;
  createdAt: string;
  status: StreamStatus;
  cancelable: boolean;
  pausable: boolean;
  transferable: boolean;
  label?: string;
  txHash: string;
  nftContract: string;
  tokenContract: string;
  progressOverride?: number;
  pausedAt?: string;
  pausedTotalMs?: number;
  events: StreamEvent[];
};

export type PaymentStatus =
  | "reconciled"
  | "pending"
  | "restricted"
  | "unmatched";

export type PaymentRecord = {
  id: string;
  date: string;
  streamId: string;
  token: "cUSDC";
  tokenContract: string;
  senderName: string;
  senderAddress: string;
  recipientName: string;
  recipientAddress: string;
  amount: number | null;
  status: PaymentStatus;
  note: string;
  txHash: string;
  blockNumber: number;
  logIndex: number;
  delegatingWallet: string;
  indexedAt: string | null;
  reconciledAt: string | null;
  classification: "recipient_withdrawal" | "sender_refund" | "pending";
  activity: string;
};

export type GrantStatus = "active" | "revoked" | "expired";

export type AuditorGrant = {
  id: string;
  auditorName: string;
  auditorAddress: string;
  organization: string;
  paymentIds: string[];
  streamIds: string[];
  token: "cUSDC";
  dateFrom: string;
  dateTo: string;
  createdAt: string;
  expiresAt: string;
  status: GrantStatus;
  authorizingWallet: string;
  grantTx: string;
  revokedAt?: string;
};

export type AccessEvent = {
  id: string;
  timestamp: string;
  actor: string;
  actorAddress?: string;
  action: string;
  resource: string;
  result: "allowed" | "denied" | "pending" | "failed";
  source: string;
  txHash?: string;
  processingSource: "application" | "goldsky-pipeline" | "reconciliation" | "lifecycle-indexer";
};

export type ActivityRecord = {
  actor?: WalletRole;
  id: string;
  type:
    | "stream.created"
    | "withdrawal.completed"
    | "stream.paused"
    | "stream.resumed"
    | "stream.transferred"
    | "stream.cancelled"
    | "stream.completed"
    | "token.wrapped"
    | "token.unwrapped";
  title: string;
  detail: string;
  timestamp: string;
  streamId?: string;
  amount?: number;
  token?: "cUSDC";
  txHash: string;
};

export const DEMO_NOW = new Date("2026-12-18T16:00:00.000Z");

export const WALLETS: Record<WalletRole, WalletIdentity> = {
  employee: {
    role: "employee",
    name: "Maya Chen",
    walletLabel: "Maya Chen",
    address: "0x7A3F6C2E8B14F0B5819D4E2C117F83A2D9B491C2",
    context: "Personal wallet",
  },
  finance: {
    role: "finance",
    name: "Acme Studio — Finance",
    walletLabel: "Acme Studio",
    address: "0x2D84B710F12D98C4AC931E71A850D6C43F2A8E17",
    context: "Finance workspace",
  },
  auditor: {
    role: "auditor",
    name: "Northline Audit",
    walletLabel: "Northline Audit",
    address: "0x4A9D5E2B8F03C7A14D6E9B5C2F7A81E3D0C24E21",
    context: "External auditor",
  },
};

export const CONTRACTS = {
  streams: "0xC4B7F1B2D9E8A6C3057F92A14D3E8B6C1F0A7D52",
  nft: "0x91A3D6E0B7C24F581E9A2C4D6F80B1E3A5C7D9F1",
  access: "0x5E8B2C4A7D10F693B1D4E8C2A6F7B902D3E51C84",
  cusdc: "0x6C4E8A1F2D7B9053E4A6C8F1B3D5E7A9C2F4B608",
  delegate: "0xD9A3E7C1B5F2846A0D3E9C2B6F8A4D1C7E5B9032",
};

export const INITIAL_STREAMS: Stream[] = [
  {
    id: "0012",
    nftId: "128",
    direction: "incoming",
    senderName: "Acme Studio",
    senderAddress: "0x2D84B710F12D98C4AC931E71A850D6C43F2A8E17",
    recipientName: "Maya Chen",
    recipientAddress: "0x7A3F6C2E8B14F0B5819D4E2C117F83A2D9B491C2",
    originalRecipientAddress: "0x7A3F6C2E8B14F0B5819D4E2C117F83A2D9B491C2",
    token: "cUSDC",
    allocation: 6000,
    withdrawn: 2400,
    start: "2026-12-01T09:00:00.000Z",
    end: "2026-12-31T09:00:00.000Z",
    createdAt: "2026-11-30T15:10:00.000Z",
    status: "active",
    cancelable: true,
    pausable: true,
    transferable: true,
    label: "Contributor retainer",
    txHash: "0x8f3a9b24d1c7e0586a2b4f9d3c7e1a5b8d0f2c6e9a4b7d1c3f5e8a0b2d4c6e8f",
    nftContract: CONTRACTS.nft,
    tokenContract: CONTRACTS.cusdc,
    events: [
      {
        id: "e-0012-1",
        label: "Stream created & funded",
        timestamp: "2026-11-30T15:10:00.000Z",
        transactionHash: "0x8f3a9b24d1c7e0586a2b4f9d3c7e1a5b8d0f2c6e9a4b7d1c3f5e8a0b2d4c6e8f",
      },
      {
        id: "e-0012-2",
        label: "Stream NFT #128 minted",
        timestamp: "2026-11-30T15:10:00.000Z",
      },
      {
        id: "e-0012-3",
        label: "Withdrawal · 2,400.00 cUSDC",
        timestamp: "2026-12-10T11:24:00.000Z",
        transactionHash: "0x2a6f0e1c4b8d3f7a9c5e2b6d8f0a1c3e5b7d9f2a4c6e8b0d1f3a5c7e9b2d4f6a",
      },
    ],
  },
  {
    id: "0015",
    nftId: "131",
    direction: "outgoing",
    senderName: "Acme Studio",
    senderAddress: "0x2D84B710F12D98C4AC931E71A850D6C43F2A8E17",
    recipientName: "Noah Williams",
    recipientAddress: "0x91C2B84F0D7A6E3C5B1F92A84D7E0C3B6A91C192",
    originalRecipientAddress: "0x91C2B84F0D7A6E3C5B1F92A84D7E0C3B6A91C192",
    token: "cUSDC",
    allocation: 4800,
    withdrawn: 480,
    start: "2026-12-16T09:00:00.000Z",
    end: "2027-01-15T09:00:00.000Z",
    createdAt: "2026-12-15T18:20:00.000Z",
    status: "active",
    cancelable: false,
    pausable: true,
    transferable: false,
    label: "Design systems",
    txHash: "0x1b4d7f9a2c6e8b0d3f5a7c9e1b4d6f8a0c2e4b6d8f1a3c5e7b9d0f2a4c6e8b1d",
    nftContract: CONTRACTS.nft,
    tokenContract: CONTRACTS.cusdc,
    events: [
      {
        id: "e-0015-1",
        label: "Stream created & funded",
        timestamp: "2026-12-15T18:20:00.000Z",
      },
      {
        id: "e-0015-2",
        label: "Stream NFT #131 minted",
        timestamp: "2026-12-15T18:20:00.000Z",
      },
    ],
  },
  {
    id: "0018",
    nftId: "134",
    direction: "outgoing",
    senderName: "Maya Chen",
    senderAddress: "0x7A3F6C2E8B14F0B5819D4E2C117F83A2D9B491C2",
    recipientName: "Liam Okafor",
    recipientAddress: "0x37D8205A1C6F9B4E2D7A8C0F5E3B6D1A9C4F37D820",
    originalRecipientAddress: "0x37D8205A1C6F9B4E2D7A8C0F5E3B6D1A9C4F37D820",
    token: "cUSDC",
    allocation: 3200,
    withdrawn: 0,
    start: "2026-12-10T12:00:00.000Z",
    end: "2027-01-09T12:00:00.000Z",
    createdAt: "2026-12-10T11:42:00.000Z",
    status: "active",
    cancelable: true,
    pausable: false,
    transferable: true,
    label: "Research collaboration",
    txHash: "0x7e2c5a9f1b4d8e0a3c6f9b2d5e8a1c4f7b0d3e6a9c2f5b8e1d4a7c0f3b6e9a2d",
    nftContract: CONTRACTS.nft,
    tokenContract: CONTRACTS.cusdc,
    events: [
      {
        id: "e-0018-1",
        label: "Stream created & funded",
        timestamp: "2026-12-10T11:42:00.000Z",
      },
      {
        id: "e-0018-2",
        label: "Stream NFT #134 minted",
        timestamp: "2026-12-10T11:42:00.000Z",
      },
    ],
  },
  {
    id: "0021",
    nftId: "137",
    direction: "incoming",
    senderName: "Acme Studio",
    senderAddress: "0x2D84B710F12D98C4AC931E71A850D6C43F2A8E17",
    recipientName: "Maya Chen",
    recipientAddress: "0x7A3F6C2E8B14F0B5819D4E2C117F83A2D9B491C2",
    originalRecipientAddress: "0x7A3F6C2E8B14F0B5819D4E2C117F83A2D9B491C2",
    token: "cUSDC",
    allocation: 1800,
    withdrawn: 0,
    start: "2026-12-20T09:00:00.000Z",
    end: "2027-01-19T09:00:00.000Z",
    createdAt: "2026-12-17T14:21:00.000Z",
    status: "scheduled",
    cancelable: true,
    pausable: true,
    transferable: true,
    label: "Q1 design sprint",
    txHash: "0x4c8e1a5d9f2b6e0c3a7d1f4b8e2c5a9d0f3b6e1c4a7d0f2b5e8c1a4d7f0b3e6c",
    nftContract: CONTRACTS.nft,
    tokenContract: CONTRACTS.cusdc,
    events: [
      {
        id: "e-0021-1",
        label: "Stream created & funded",
        timestamp: "2026-12-17T14:21:00.000Z",
      },
      {
        id: "e-0021-2",
        label: "Stream NFT #137 minted",
        timestamp: "2026-12-17T14:21:00.000Z",
      },
    ],
  },
  {
    id: "0024",
    nftId: "140",
    direction: "incoming",
    senderName: "Acme Studio",
    senderAddress: "0x2D84B710F12D98C4AC931E71A850D6C43F2A8E17",
    recipientName: "Maya Chen",
    recipientAddress: "0x7A3F6C2E8B14F0B5819D4E2C117F83A2D9B491C2",
    originalRecipientAddress: "0x7A3F6C2E8B14F0B5819D4E2C117F83A2D9B491C2",
    token: "cUSDC",
    allocation: 2400,
    withdrawn: 600,
    start: "2026-12-02T10:00:00.000Z",
    end: "2027-01-01T10:00:00.000Z",
    createdAt: "2026-12-01T16:00:00.000Z",
    status: "paused",
    cancelable: true,
    pausable: true,
    transferable: false,
    label: "Advisory retainer",
    txHash: "0x9d1f4a7c0e3b6d9f2a5c8e1b4d7f0a3c6e9b2d5f8a1c4e7b0d3f6a9c2e5b8d1f",
    nftContract: CONTRACTS.nft,
    tokenContract: CONTRACTS.cusdc,
    progressOverride: 0.42,
    pausedAt: "2026-12-14T08:30:00.000Z",
    pausedTotalMs: 0,
    events: [
      {
        id: "e-0024-1",
        label: "Stream created & funded",
        timestamp: "2026-12-01T16:00:00.000Z",
      },
      {
        id: "e-0024-2",
        label: "Stream paused by sender",
        timestamp: "2026-12-14T08:30:00.000Z",
      },
    ],
  },
  {
    id: "0008",
    nftId: "092",
    direction: "outgoing",
    senderName: "Acme Studio",
    senderAddress: "0x2D84B710F12D98C4AC931E71A850D6C43F2A8E17",
    recipientName: "Sofia Ramirez",
    recipientAddress: "0x82B4E0C6A9D1F3B5E7C0A2D4F6B8E1C3A5D7F9B1",
    originalRecipientAddress: "0x82B4E0C6A9D1F3B5E7C0A2D4F6B8E1C3A5D7F9B1",
    token: "cUSDC",
    allocation: 6000,
    withdrawn: 6000,
    start: "2026-11-01T09:00:00.000Z",
    end: "2026-12-01T09:00:00.000Z",
    createdAt: "2026-10-31T15:00:00.000Z",
    status: "completed",
    cancelable: false,
    pausable: true,
    transferable: false,
    label: "Monthly retainer",
    txHash: "0x3e6b9d2f5a8c1e4b7d0f3a6c9e2b5d8f1a4c7e0b3d6f9a2c5e8b1d4f7a0c3e6b",
    nftContract: CONTRACTS.nft,
    tokenContract: CONTRACTS.cusdc,
    progressOverride: 1,
    events: [
      {
        id: "e-0008-1",
        label: "Stream created & funded",
        timestamp: "2026-10-31T15:00:00.000Z",
      },
      {
        id: "e-0008-2",
        label: "Final withdrawal · 6,000.00 cUSDC",
        timestamp: "2026-12-01T09:03:00.000Z",
      },
      {
        id: "e-0008-3",
        label: "Stream completed",
        timestamp: "2026-12-01T09:03:00.000Z",
      },
    ],
  },
  {
    id: "0004",
    nftId: "073",
    direction: "outgoing",
    senderName: "Maya Chen",
    senderAddress: "0x7A3F6C2E8B14F0B5819D4E2C117F83A2D9B491C2",
    recipientName: "Ava Patel",
    recipientAddress: "0x53A9B1C7D3E5F0A2B4C6D8E0F1A3B5C7D9E1F3A5",
    originalRecipientAddress: "0x53A9B1C7D3E5F0A2B4C6D8E0F1A3B5C7D9E1F3A5",
    token: "cUSDC",
    allocation: 2150,
    withdrawn: 2150,
    start: "2026-11-12T10:00:00.000Z",
    end: "2026-12-12T10:00:00.000Z",
    createdAt: "2026-11-11T18:04:00.000Z",
    status: "completed",
    cancelable: true,
    pausable: false,
    transferable: true,
    label: "Illustration project",
    txHash: "0x6a1c4f8b2d5e9a0c3f6b1d4e7a9c2f5b8d0e3a6c9f2b5d8e1a4c7f0b3d6e9a2c",
    nftContract: CONTRACTS.nft,
    tokenContract: CONTRACTS.cusdc,
    progressOverride: 1,
    events: [
      {
        id: "e-0004-1",
        label: "Stream created & funded",
        timestamp: "2026-11-11T18:04:00.000Z",
      },
      {
        id: "e-0004-2",
        label: "Stream completed",
        timestamp: "2026-12-12T10:02:00.000Z",
      },
    ],
  },
  {
    id: "0027",
    nftId: "143",
    direction: "outgoing",
    senderName: "Acme Studio",
    senderAddress: "0x2D84B710F12D98C4AC931E71A850D6C43F2A8E17",
    recipientName: "0x12F6…9A33",
    recipientAddress: "0x12F6C84A0D7B9E1F3C5A7D9E2B4F6C8A0D1E9A33",
    originalRecipientAddress: "0x12F6C84A0D7B9E1F3C5A7D9E2B4F6C8A0D1E9A33",
    token: "cUSDC",
    allocation: 1500,
    withdrawn: 150,
    start: "2026-12-05T09:00:00.000Z",
    end: "2026-12-19T09:00:00.000Z",
    createdAt: "2026-12-04T17:00:00.000Z",
    status: "cancelled",
    cancelable: true,
    pausable: false,
    transferable: false,
    label: "Short sprint",
    txHash: "0x0b3d6f9a2c5e8b1d4f7a0c3e6b9d2f5a8c1e4b7d0f3a6c9e2b5d8f1a4c7e0b3d",
    nftContract: CONTRACTS.nft,
    tokenContract: CONTRACTS.cusdc,
    progressOverride: 0.31,
    events: [
      {
        id: "e-0027-1",
        label: "Stream created & funded",
        timestamp: "2026-12-04T17:00:00.000Z",
      },
      {
        id: "e-0027-2",
        label: "Stream cancelled by sender",
        timestamp: "2026-12-14T09:15:00.000Z",
      },
      {
        id: "e-0027-3",
        label: "Refund processed to sender",
        timestamp: "2026-12-14T09:15:00.000Z",
      },
    ],
  },
];

export const INITIAL_PAYMENTS: PaymentRecord[] = [
  {
    id: "pay-001",
    date: "2026-12-18T11:24:00.000Z",
    streamId: "0012",
    token: "cUSDC",
    tokenContract: CONTRACTS.cusdc,
    senderName: "Acme Studio",
    senderAddress: "0x2D84B710F12D98C4AC931E71A850D6C43F2A8E17",
    recipientName: "Maya Chen",
    recipientAddress: "0x7A3F6C2E8B14F0B5819D4E2C117F83A2D9B491C2",
    amount: 6250,
    status: "reconciled",
    note: "Matched to withdrawal event on stream #0012",
    txHash: "0x2a6f0e1c4b8d3f7a9c5e2b6d8f0a1c3e5b7d9f2a4c6e8b0d1f3a5c7e9b2d4f6a",
    blockNumber: 68421904,
    logIndex: 14,
    delegatingWallet: CONTRACTS.delegate,
    indexedAt: "2026-12-18T11:25:08.000Z",
    reconciledAt: "2026-12-18T11:25:12.000Z",
    classification: "recipient_withdrawal",
    activity: "Recipient withdrawal — matched to stream lifecycle event",
  },
  {
    id: "pay-002",
    date: "2026-12-18T09:12:00.000Z",
    streamId: "0015",
    token: "cUSDC",
    tokenContract: CONTRACTS.cusdc,
    senderName: "Acme Studio",
    senderAddress: "0x2D84B710F12D98C4AC931E71A850D6C43F2A8E17",
    recipientName: "Noah Williams",
    recipientAddress: "0x91C2B84F0D7A6E3C5B1F92A84D7E0C3B6A91C192",
    amount: 4800,
    status: "reconciled",
    note: "Matched to withdrawal event on stream #0015",
    txHash: "0x7c1e4a7d0f3b6c9a2e5d8f1b4a7c0e3d6f9a2c5b8e1d4f7a0c3e6b9d2f5a8c1e",
    blockNumber: 68418420,
    logIndex: 8,
    delegatingWallet: CONTRACTS.delegate,
    indexedAt: "2026-12-18T09:13:02.000Z",
    reconciledAt: "2026-12-18T09:13:07.000Z",
    classification: "recipient_withdrawal",
    activity: "Recipient withdrawal — matched to stream lifecycle event",
  },
  {
    id: "pay-003",
    date: "2026-12-17T16:45:00.000Z",
    streamId: "0018",
    token: "cUSDC",
    tokenContract: CONTRACTS.cusdc,
    senderName: "Maya Chen",
    senderAddress: "0x7A3F6C2E8B14F0B5819D4E2C117F83A2D9B491C2",
    recipientName: "Liam Okafor",
    recipientAddress: "0x37D8205A1C6F9B4E2D7A8C0F5E3B6D1A9C4F37D820",
    amount: 3200,
    status: "reconciled",
    note: "Matched to withdrawal event on stream #0018",
    txHash: "0x5b8e1d4a7c0f3b6e9a2d5c8f1b4e7a0d3c6f9b2e5a8d1c4f7b0e3a6d9c2f5b8e",
    blockNumber: 68390812,
    logIndex: 21,
    delegatingWallet: CONTRACTS.delegate,
    indexedAt: "2026-12-17T16:46:14.000Z",
    reconciledAt: "2026-12-17T16:46:18.000Z",
    classification: "recipient_withdrawal",
    activity: "Recipient withdrawal — matched to stream lifecycle event",
  },
  {
    id: "pay-004",
    date: "2026-12-17T13:05:00.000Z",
    streamId: "0021",
    token: "cUSDC",
    tokenContract: CONTRACTS.cusdc,
    senderName: "Acme Studio",
    senderAddress: "0x2D84B710F12D98C4AC931E71A850D6C43F2A8E17",
    recipientName: "0x21C7…C721",
    recipientAddress: "0x21C721A8D4F6B0C2E4A6F8D0B2C4E6A8F0D2C721",
    amount: 2450,
    status: "reconciled",
    note: "Matched to withdrawal event on stream #0021",
    txHash: "0x9f2c5b8e1d4a7c0f3b6e9a2d5c8f1b4e7a0d3c6f9b2e5a8d1c4f7b0e3a6d9c2f",
    blockNumber: 68384110,
    logIndex: 6,
    delegatingWallet: CONTRACTS.delegate,
    indexedAt: "2026-12-17T13:06:01.000Z",
    reconciledAt: "2026-12-17T13:06:05.000Z",
    classification: "recipient_withdrawal",
    activity: "Recipient withdrawal — matched to stream lifecycle event",
  },
  {
    id: "pay-005",
    date: "2026-12-16T10:30:00.000Z",
    streamId: "0008",
    token: "cUSDC",
    tokenContract: CONTRACTS.cusdc,
    senderName: "Acme Studio",
    senderAddress: "0x2D84B710F12D98C4AC931E71A850D6C43F2A8E17",
    recipientName: "Sofia Ramirez",
    recipientAddress: "0x82B4E0C6A9D1F3B5E7C0A2D4F6B8E1C3A5D7F9B1",
    amount: 6000,
    status: "reconciled",
    note: "Final settlement matched on stream #0008",
    txHash: "0x1d4a7c0f3b6e9a2d5c8f1b4e7a0d3c6f9b2e5a8d1c4f7b0e3a6d9c2f5b8e1d4a",
    blockNumber: 68291044,
    logIndex: 12,
    delegatingWallet: CONTRACTS.delegate,
    indexedAt: "2026-12-16T10:31:08.000Z",
    reconciledAt: "2026-12-16T10:31:13.000Z",
    classification: "recipient_withdrawal",
    activity: "Final recipient withdrawal — stream completed",
  },
  {
    id: "pay-006",
    date: "2026-12-15T18:10:00.000Z",
    streamId: "0004",
    token: "cUSDC",
    tokenContract: CONTRACTS.cusdc,
    senderName: "Maya Chen",
    senderAddress: "0x7A3F6C2E8B14F0B5819D4E2C117F83A2D9B491C2",
    recipientName: "Ava Patel",
    recipientAddress: "0x53A9B1C7D3E5F0A2B4C6D8E0F1A3B5C7D9E1F3A5",
    amount: 2150,
    status: "reconciled",
    note: "Final settlement matched on stream #0004",
    txHash: "0x4e7a0d3c6f9b2e5a8d1c4f7b0e3a6d9c2f5b8e1d4a7c0f3b6e9a2d5c8f1b4e7a",
    blockNumber: 68221470,
    logIndex: 19,
    delegatingWallet: CONTRACTS.delegate,
    indexedAt: "2026-12-15T18:11:03.000Z",
    reconciledAt: "2026-12-15T18:11:08.000Z",
    classification: "recipient_withdrawal",
    activity: "Final recipient withdrawal — stream completed",
  },
  {
    id: "pay-007",
    date: "2026-12-18T13:42:00.000Z",
    streamId: "0024",
    token: "cUSDC",
    tokenContract: CONTRACTS.cusdc,
    senderName: "Acme Studio",
    senderAddress: "0x2D84B710F12D98C4AC931E71A850D6C43F2A8E17",
    recipientName: "Maya Chen",
    recipientAddress: "0x7A3F6C2E8B14F0B5819D4E2C117F83A2D9B491C2",
    amount: null,
    status: "pending",
    note: "Payment confirmed onchain. Financial record is synchronizing.",
    txHash: "0x8a1c4f7b0e3d6f9a2c5b8e1d4a7f0c3b6e9d2a5c8f1b4e7d0a3c6f9b2e5d8a1c",
    blockNumber: 68423710,
    logIndex: 4,
    delegatingWallet: CONTRACTS.delegate,
    indexedAt: null,
    reconciledAt: null,
    classification: "pending",
    activity: "Awaiting Goldsky confidential transfer record",
  },
  {
    id: "pay-008",
    date: "2026-12-14T09:15:00.000Z",
    streamId: "0027",
    token: "cUSDC",
    tokenContract: CONTRACTS.cusdc,
    senderName: "Acme Studio",
    senderAddress: "0x2D84B710F12D98C4AC931E71A850D6C43F2A8E17",
    recipientName: "0x12F6…9A33",
    recipientAddress: "0x12F6C84A0D7B9E1F3C5A7D9E2B4F6C8A0D1E9A33",
    amount: null,
    status: "restricted",
    note: "Delegation unavailable for this transfer. Excluded from totals.",
    txHash: "0x6f9b2e5a8d1c4f7b0e3a6d9c2f5b8e1d4a7c0f3b6e9a2d5c8f1b4e7a0d3c6f9b",
    blockNumber: 68154298,
    logIndex: 11,
    delegatingWallet: CONTRACTS.delegate,
    indexedAt: "2026-12-14T09:16:33.000Z",
    reconciledAt: "2026-12-14T09:16:40.000Z",
    classification: "recipient_withdrawal",
    activity: "Restricted amount — not interpreted as zero value",
  },
];

export const INITIAL_GRANTS: AuditorGrant[] = [
  {
    id: "grant-001",
    auditorName: "Marta Ruiz",
    auditorAddress: "0x9E31C7A4D0F2B5E8C1A3D6F9B2E4C7A0D3F5B9E31",
    organization: "Acme Studio",
    paymentIds: ["pay-005"],
    streamIds: ["0008"],
    token: "cUSDC",
    dateFrom: "2026-12-01",
    dateTo: "2026-12-31",
    createdAt: "2026-12-16T12:00:00.000Z",
    expiresAt: "2027-01-15T23:59:00.000Z",
    status: "active",
    authorizingWallet: "0x2D84B710F12D98C4AC931E71A850D6C43F2A8E17",
    grantTx: "0x3a6d9c2f5b8e1d4a7c0f3b6e9a2d5c8f1b4e7a0d3c6f9b2e5a8d1c4f7b0e3a6d",
  },
  {
    id: "grant-002",
    auditorName: "Priya Shah",
    auditorAddress: "0x6F2A8C4D1E7B9F0A3C5D8E1B4F7A0C2D5E8B6F2A",
    organization: "Acme Studio",
    paymentIds: ["pay-003"],
    streamIds: ["0018"],
    token: "cUSDC",
    dateFrom: "2026-12-01",
    dateTo: "2026-12-31",
    createdAt: "2026-12-10T09:00:00.000Z",
    expiresAt: "2027-01-10T23:59:00.000Z",
    status: "revoked",
    authorizingWallet: "0x2D84B710F12D98C4AC931E71A850D6C43F2A8E17",
    grantTx: "0x2e5a8d1c4f7b0e3a6d9c2f5b8e1d4a7c0f3b6e9a2d5c8f1b4e7a0d3c6f9b2e5a",
    revokedAt: "2026-12-15T10:20:00.000Z",
  },
];

export const INITIAL_ACCESS_LOG: AccessEvent[] = [
  {
    id: "evt-101",
    timestamp: "2026-12-18T15:54:00.000Z",
    actor: "Northline Audit",
    actorAddress: "0x4A9D5E2B8F03C7A14D6E9B5C2F7A81E3D0C24E21",
    action: "Financial record requested",
    resource: "payment:pay-001",
    result: "denied",
    source: "no active grant",
    processingSource: "application",
  },
  {
    id: "evt-102",
    timestamp: "2026-12-18T15:51:00.000Z",
    actor: "goldsky-pipeline",
    action: "Goldsky decryption succeeded",
    resource: "confidential-transfer:pay-001",
    result: "allowed",
    source: "protocol delegation · 0xD9A3…9032",
    txHash: "0x2a6f0e1c4b8d3f7a9c5e2b6d8f0a1c3e5b7d9f2a4c6e8b0d1f3a5c7e9b2d4f6a",
    processingSource: "goldsky-pipeline",
  },
  {
    id: "evt-103",
    timestamp: "2026-12-18T15:51:04.000Z",
    actor: "reconciliation-worker",
    action: "Settlement reconciled",
    resource: "payment:pay-001 → stream:0012",
    result: "allowed",
    source: "receipt + log index match",
    txHash: "0x2a6f0e1c4b8d3f7a9c5e2b6d8f0a1c3e5b7d9f2a4c6e8b0d1f3a5c7e9b2d4f6a",
    processingSource: "reconciliation",
  },
  {
    id: "evt-104",
    timestamp: "2026-12-18T15:48:00.000Z",
    actor: "Acme Studio — Finance",
    actorAddress: "0x2D84B710F12D98C4AC931E71A850D6C43F2A8E17",
    action: "Authorized dashboard opened",
    resource: "workspace:acme-studio",
    result: "allowed",
    source: "finance membership",
    processingSource: "application",
  },
  {
    id: "evt-105",
    timestamp: "2026-12-18T15:40:00.000Z",
    actor: "goldsky-pipeline",
    action: "Goldsky decryption failed",
    resource: "confidential-transfer:pay-008",
    result: "failed",
    source: "protocol delegation unavailable",
    txHash: "0x6f9b2e5a8d1c4f7b0e3a6d9c2f5b8e1d4a7c0f3b6e9a2d5c8f1b4e7a0d3c6f9b",
    processingSource: "goldsky-pipeline",
  },
  {
    id: "evt-106",
    timestamp: "2026-12-16T12:00:00.000Z",
    actor: "Acme Studio — Finance",
    actorAddress: "0x2D84B710F12D98C4AC931E71A850D6C43F2A8E17",
    action: "Auditor access granted",
    resource: "grant:grant-001",
    result: "allowed",
    source: "finance authorization",
    txHash: "0x3a6d9c2f5b8e1d4a7c0f3b6e9a2d5c8f1b4e7a0d3c6f9b2e5a8d1c4f7b0e3a6d",
    processingSource: "application",
  },
  {
    id: "evt-107",
    timestamp: "2026-12-15T10:20:00.000Z",
    actor: "Acme Studio — Finance",
    actorAddress: "0x2D84B710F12D98C4AC931E71A850D6C43F2A8E17",
    action: "Auditor access revoked",
    resource: "grant:grant-002",
    result: "allowed",
    source: "finance authorization",
    processingSource: "application",
  },
];

export const INITIAL_ACTIVITY: ActivityRecord[] = [
  {
    id: "act-01",
    type: "withdrawal.completed",
    title: "Withdrawal completed",
    detail: "Stream #0012 · cUSDC settlement",
    timestamp: "2026-12-18T11:24:00.000Z",
    streamId: "0012",
    amount: 250,
    token: "cUSDC",
    txHash: "0x2a6f0e1c4b8d3f7a9c5e2b6d8f0a1c3e5b7d9f2a4c6e8b0d1f3a5c7e9b2d4f6a",
  },
  {
    id: "act-02",
    type: "stream.paused",
    title: "Stream paused",
    detail: "Stream #0024 · Advisory retainer",
    timestamp: "2026-12-14T08:30:00.000Z",
    streamId: "0024",
    txHash: "0x9d1f4a7c0e3b6d9f2a5c8e1b4d7f0a3c6e9b2d5f8a1c4e7b0d3f6a9c2e5b8d1f",
  },
  {
    id: "act-03",
    type: "stream.created",
    title: "Stream created",
    detail: "Stream #0021 · Q1 design sprint",
    timestamp: "2026-12-17T14:21:00.000Z",
    streamId: "0021",
    txHash: "0x4c8e1a5d9f2b6e0c3a7d1f4b8e2c5a9d0f3b6e1c4a7d0f2b5e8c1a4d7f0b3e6c",
  },
  {
    id: "act-04",
    type: "stream.transferred",
    title: "Stream NFT transferred",
    detail: "Stream #0012 · ownership confirmed",
    timestamp: "2026-12-12T16:30:00.000Z",
    streamId: "0012",
    txHash: "0x5e8c1a4d7f0b3e6c9a2d5f8b1e4c7a0d3f6b9e2c5a8d1f4b7e0c3a6d9f2b5e8c",
  },
  {
    id: "act-05",
    type: "stream.created",
    title: "Stream created",
    detail: "Stream #0018 · Research collaboration",
    timestamp: "2026-12-10T11:42:00.000Z",
    streamId: "0018",
    txHash: "0x7e2c5a9f1b4d8e0a3c6f9b2d5e8a1c4f7b0d3e6a9c2f5b8e1d4a7c0f3b6e9a2d",
  },
  {
    id: "act-06",
    type: "token.wrapped",
    title: "Tokens wrapped",
    detail: "USDC → cUSDC · confidential balance updated",
    timestamp: "2026-12-09T13:14:00.000Z",
    amount: 7500,
    token: "cUSDC",
    txHash: "0x1a4c7e0b3d6f9a2c5e8b1d4f7a0c3e6b9d2f5a8c1e4b7d0f3a6c9e2b5d8f1a4c",
  },
];

export function getStreamProgress(stream: Stream, now = DEMO_NOW) {
  if (stream.progressOverride !== undefined) return stream.progressOverride;

  if (stream.status === "completed") return 1;
  if (stream.status === "cancelled") return 0;
  const start = new Date(stream.start).getTime();
  const end = new Date(stream.end).getTime();
  const paused = stream.pausedTotalMs ?? 0;
  const activeDuration = Math.max(1, end - start - paused);
  return Math.min(
    1,
    Math.max(0, (now.getTime() - start - paused) / activeDuration),
  );
}

export function getStreamMetrics(stream: Stream, now = DEMO_NOW) {
  const progress = getStreamProgress(stream, now);
  const paused = stream.pausedTotalMs ?? 0;
  const durationSeconds = Math.max(
    1,
    (new Date(stream.end).getTime() - new Date(stream.start).getTime() - paused) / 1000,
  );
  const ratePerSecond = stream.allocation / durationSeconds;
  const accrued = progress === 1 ? stream.allocation : Math.floor(stream.allocation * progress * 1e6) / 1e6;
  const withdrawable = Math.max(0, accrued - stream.withdrawn);
  const remaining = Math.max(0, stream.allocation - stream.withdrawn);
  const funded = stream.allocation;
  const unearned = Math.max(0, funded - stream.withdrawn - withdrawable);
  return {
    progress,
    durationSeconds,
    ratePerSecond,
    accrued,
    withdrawable,
    remaining,
    unearned,
  };
}

export function streamForWallet(stream: Stream, role: WalletRole) {
  const wallet = WALLETS[role];
  if (role === "finance") {
    return (
      stream.senderAddress.toLowerCase() === wallet.address.toLowerCase() ||
      stream.recipientAddress.toLowerCase() === wallet.address.toLowerCase()
    );
  }
  return (
    stream.senderAddress.toLowerCase() === wallet.address.toLowerCase() ||
    stream.recipientAddress.toLowerCase() === wallet.address.toLowerCase()
  );
}

export function directionForWallet(stream: Stream, role: WalletRole): Direction {
  const wallet = WALLETS[role];
  return stream.recipientAddress.toLowerCase() === wallet.address.toLowerCase()
    ? "incoming"
    : "outgoing";
}
