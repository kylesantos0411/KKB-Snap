import { PaymentRequest, SplitSummary, TabStatus } from "@/types/domain";

export function finalizationError(summary: SplitSummary) {
  if (summary.unclaimedSubtotalCents > 0) {
    return "Every priced item must be claimed before locking";
  }
  if (summary.assignedTotalCents !== summary.receiptTotalCents) {
    return "Payment totals do not reconcile";
  }
  return undefined;
}

export function canReopenTab(requests: PaymentRequest[]) {
  return requests.every((request) => request.status === "pending");
}

export function statusAfterPaymentConfirmation(current: TabStatus, requests: PaymentRequest[]): TabStatus {
  return requests.length > 0 && requests.every((request) => request.status === "paid") ? "settled" : current;
}
