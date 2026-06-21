export type ItemSource = "ocr" | "manual" | "sample";
export type ParticipantRole = "host" | "guest";
export type PaymentProvider = "gcash" | "maya" | "qrph" | "other";
export type PaymentStatus = "pending" | "sent" | "paid";
export type TabStatus = "draft" | "open" | "locked" | "settled";
export type AuthStatus = "loading" | "signedOut" | "anonymous" | "authenticated";

export interface Profile {
  userId: string;
  displayName: string;
  createdAt: string;
  updatedAt: string;
}

export interface AppUser {
  id: string;
  email?: string;
  isAnonymous: boolean;
  profile?: Profile;
}

export interface TabPreview {
  tabId: string;
  inviteCode: string;
  merchantName: string;
  hostName: string;
  participantCount: number;
  status: TabStatus;
}

export interface TabRecord {
  id: string;
  inviteCode: string;
  createdByUserId?: string;
  merchantName: string;
  receiptDate?: string;
  taxCents: number;
  serviceChargeCents: number;
  tipCents: number;
  status: TabStatus;
  hostParticipantId: string;
  createdAt: string;
  updatedAt?: string;
}

export interface Participant {
  id: string;
  tabId: string;
  userId?: string;
  displayName: string;
  role: ParticipantRole;
  avatarColor: string;
  joinedAt: string;
}

export interface ReceiptItem {
  id: string;
  tabId: string;
  name: string;
  quantity: number;
  unitPriceCents: number;
  totalPriceCents: number;
  sortOrder: number;
  confidence?: number;
  source: ItemSource;
}

export interface ItemClaim {
  id: string;
  tabId: string;
  itemId: string;
  participantId: string;
  createdAt: string;
}

export interface PaymentProfile {
  id: string;
  userId?: string;
  displayName: string;
  provider: PaymentProvider;
  accountHint?: string;
  paymentUri?: string;
  qrImageUrl?: string;
  isDefault: boolean;
}

export interface PaymentRequest {
  id: string;
  tabId: string;
  participantId: string;
  amountCents: number;
  status: PaymentStatus;
  sentAt?: string;
  paidAt?: string;
}

export interface KkbTab {
  tab: TabRecord;
  participants: Participant[];
  items: ReceiptItem[];
  claims: ItemClaim[];
  paymentRequests: PaymentRequest[];
  hostPaymentProfile?: PaymentProfile;
}

export interface ReceiptDraftItem {
  name: string;
  quantity: number;
  unitPriceCents: number;
  totalPriceCents: number;
  confidence?: number;
}

export interface ReceiptDraft {
  merchantName?: string;
  receiptDate?: string;
  subtotalCents?: number;
  totalCents?: number;
  taxCents?: number;
  items: ReceiptDraftItem[];
  raw?: unknown;
}

export interface ParticipantSplit {
  participantId: string;
  displayName: string;
  itemSubtotalCents: number;
  sharedChargeCents: number;
  totalCents: number;
  paidCents: number;
  paymentStatus: PaymentStatus;
  itemIds: string[];
}

export interface SplitSummary {
  participants: ParticipantSplit[];
  claimedSubtotalCents: number;
  unclaimedSubtotalCents: number;
  sharedChargeCents: number;
  assignedSharedChargeCents: number;
  assignedTotalCents: number;
  receiptTotalCents: number;
}
