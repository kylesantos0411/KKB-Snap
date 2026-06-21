import assert from "node:assert/strict";
import test from "node:test";
import { canReopenTab, finalizationError, statusAfterPaymentConfirmation } from "./tabLifecycle";
import { PaymentRequest, SplitSummary } from "../types/domain";

function summary(patch: Partial<SplitSummary> = {}): SplitSummary {
  return {
    participants: [],
    claimedSubtotalCents: 1000,
    unclaimedSubtotalCents: 0,
    sharedChargeCents: 100,
    assignedSharedChargeCents: 100,
    assignedTotalCents: 1100,
    receiptTotalCents: 1100,
    ...patch,
  };
}

function payment(status: PaymentRequest["status"]): PaymentRequest {
  return {
    id: status,
    tabId: "tab",
    participantId: status,
    amountCents: 550,
    status,
  };
}

test("blocks finalization for unclaimed or unreconciled totals", () => {
  assert.match(finalizationError(summary({ unclaimedSubtotalCents: 100 })) ?? "", /claimed/);
  assert.match(finalizationError(summary({ assignedTotalCents: 1099 })) ?? "", /reconcile/);
  assert.equal(finalizationError(summary()), undefined);
});

test("allows reopening only before a payment is sent", () => {
  assert.equal(canReopenTab([payment("pending"), payment("pending")]), true);
  assert.equal(canReopenTab([payment("sent")]), false);
  assert.equal(canReopenTab([payment("paid")]), false);
});

test("settles only after every payment is confirmed", () => {
  assert.equal(statusAfterPaymentConfirmation("locked", [payment("paid"), payment("sent")]), "locked");
  assert.equal(statusAfterPaymentConfirmation("locked", [payment("paid"), payment("paid")]), "settled");
});
