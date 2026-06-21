import assert from "node:assert/strict";
import test from "node:test";
import { calculateSplit } from "./splitMath";
import { ItemClaim, Participant, ReceiptItem, TabRecord } from "../types/domain";

function baseTab(patch: Partial<TabRecord> = {}): TabRecord {
  return {
    id: "tab_1",
    inviteCode: "ABC123",
    merchantName: "Test Cafe",
    taxCents: 0,
    serviceChargeCents: 0,
    tipCents: 0,
    status: "open",
    hostParticipantId: "a",
    createdAt: "2026-06-15T00:00:00.000Z",
    ...patch,
  };
}

const participants: Participant[] = [
  {
    id: "a",
    tabId: "tab_1",
    displayName: "Ava",
    role: "host",
    avatarColor: "#0f766e",
    joinedAt: "2026-06-15T00:00:00.000Z",
  },
  {
    id: "b",
    tabId: "tab_1",
    displayName: "Ben",
    role: "guest",
    avatarColor: "#2563eb",
    joinedAt: "2026-06-15T00:00:00.000Z",
  },
];

function item(id: string, totalPriceCents: number): ReceiptItem {
  return {
    id,
    tabId: "tab_1",
    name: id,
    quantity: 1,
    unitPriceCents: totalPriceCents,
    totalPriceCents,
    sortOrder: 0,
    source: "manual",
  };
}

function claim(id: string, itemId: string, participantId: string): ItemClaim {
  return {
    id,
    tabId: "tab_1",
    itemId,
    participantId,
    createdAt: "2026-06-15T00:00:00.000Z",
  };
}

test("splits shared items and allocates tax/tip proportionally", () => {
  const summary = calculateSplit(
    baseTab({ taxCents: 300, tipCents: 200 }),
    participants,
    [item("fries", 1000), item("pasta", 2000)],
    [claim("c1", "fries", "a"), claim("c2", "fries", "b"), claim("c3", "pasta", "a")],
  );

  assert.equal(summary.claimedSubtotalCents, 3000);
  assert.equal(summary.assignedSharedChargeCents, 500);
  assert.equal(summary.assignedTotalCents, 3500);
  assert.deepEqual(
    summary.participants.map((participant) => participant.totalCents),
    [2917, 583],
  );
});

test("keeps unclaimed items out of participant totals", () => {
  const summary = calculateSplit(baseTab({ taxCents: 120 }), participants, [item("solo", 1000)], []);

  assert.equal(summary.unclaimedSubtotalCents, 1000);
  assert.equal(summary.assignedSharedChargeCents, 0);
  assert.equal(summary.assignedTotalCents, 0);
});

test("reconciles centavo remainders deterministically", () => {
  const threeParticipants = [
    ...participants,
    {
      id: "c",
      tabId: "tab_1",
      displayName: "Cia",
      role: "guest" as const,
      avatarColor: "#b45309",
      joinedAt: "2026-06-15T00:00:00.000Z",
    },
  ];
  const summary = calculateSplit(
    baseTab(),
    threeParticipants,
    [item("lumpia", 100)],
    [claim("c1", "lumpia", "a"), claim("c2", "lumpia", "b"), claim("c3", "lumpia", "c")],
  );

  assert.deepEqual(
    summary.participants.map((participant) => participant.itemSubtotalCents),
    [34, 33, 33],
  );
  assert.equal(summary.assignedTotalCents, 100);
});
