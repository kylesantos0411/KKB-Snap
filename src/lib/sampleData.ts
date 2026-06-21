import { KkbTab, PaymentProfile, ReceiptDraft } from "@/types/domain";
import { inviteCode, randomId } from "./ids";

const now = new Date().toISOString();

export const demoPaymentProfile: PaymentProfile = {
  id: "profile_demo",
  displayName: "KKB Host",
  provider: "gcash",
  accountHint: "GCash / Maya receive QR",
  paymentUri: "KKB Snap demo payment QR",
  isDefault: true,
};

export const demoReceiptDraft: ReceiptDraft = {
  merchantName: "Merienda Table",
  receiptDate: "2026-06-15",
  taxCents: 4620,
  totalCents: 43120,
  items: [
    { name: "Crispy Sisig", quantity: 1, unitPriceCents: 18500, totalPriceCents: 18500, confidence: 0.97 },
    { name: "Garlic Rice", quantity: 2, unitPriceCents: 4500, totalPriceCents: 9000, confidence: 0.93 },
    { name: "Calamansi Juice", quantity: 3, unitPriceCents: 5500, totalPriceCents: 16500, confidence: 0.9 },
    { name: "Service Water", quantity: 1, unitPriceCents: 0, totalPriceCents: 0, confidence: 0.75 },
  ],
};

export function createDemoTab(hostName = "You", paymentProfile: PaymentProfile = demoPaymentProfile): KkbTab {
  const tabId = randomId("tab");
  const hostId = randomId("participant");

  return {
    tab: {
      id: tabId,
      inviteCode: inviteCode(),
      merchantName: demoReceiptDraft.merchantName ?? "Untitled tab",
      receiptDate: demoReceiptDraft.receiptDate,
      taxCents: demoReceiptDraft.taxCents ?? 0,
      serviceChargeCents: 0,
      tipCents: 5000,
      status: "open",
      hostParticipantId: hostId,
      createdAt: now,
      updatedAt: now,
    },
    participants: [
      {
        id: hostId,
        tabId,
        displayName: hostName,
        role: "host",
        avatarColor: "#0f766e",
        joinedAt: now,
      },
      {
        id: randomId("participant"),
        tabId,
        displayName: "Mika",
        role: "guest",
        avatarColor: "#b45309",
        joinedAt: now,
      },
      {
        id: randomId("participant"),
        tabId,
        displayName: "Paolo",
        role: "guest",
        avatarColor: "#2563eb",
        joinedAt: now,
      },
    ],
    items: demoReceiptDraft.items
      .filter((item) => item.totalPriceCents > 0)
      .map((item, index) => ({
        id: randomId("item"),
        tabId,
        name: item.name,
        quantity: item.quantity,
        unitPriceCents: item.unitPriceCents,
        totalPriceCents: item.totalPriceCents,
        sortOrder: index,
        confidence: item.confidence,
        source: "sample",
      })),
    claims: [],
    paymentRequests: [],
    hostPaymentProfile: paymentProfile,
  };
}
