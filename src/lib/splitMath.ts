import {
  ItemClaim,
  Participant,
  PaymentRequest,
  PaymentStatus,
  ReceiptItem,
  SplitSummary,
  TabRecord,
} from "@/types/domain";
import { normalizeCents } from "./money";

function emptyAmountMap(participants: Participant[]): Record<string, number> {
  return Object.fromEntries(participants.map((participant) => [participant.id, 0]));
}

function splitEvenly(amountCents: number, participantIds: string[]): Record<string, number> {
  if (participantIds.length === 0) {
    return {};
  }

  const sortedIds = [...participantIds].sort();
  const baseShare = Math.floor(amountCents / sortedIds.length);
  let remainder = amountCents - baseShare * sortedIds.length;

  return Object.fromEntries(
    sortedIds.map((participantId) => {
      const share = baseShare + (remainder > 0 ? 1 : 0);
      remainder -= remainder > 0 ? 1 : 0;
      return [participantId, share];
    }),
  );
}

function allocateProportionally(
  amountCents: number,
  weights: Record<string, number>,
): Record<string, number> {
  const positiveEntries = Object.entries(weights).filter(([, amount]) => amount > 0);
  const totalWeight = positiveEntries.reduce((sum, [, amount]) => sum + amount, 0);

  if (amountCents <= 0 || totalWeight <= 0) {
    return Object.fromEntries(Object.keys(weights).map((participantId) => [participantId, 0]));
  }

  const allocations = positiveEntries.map(([participantId, weight]) => {
    const exact = (amountCents * weight) / totalWeight;
    const floor = Math.floor(exact);
    return {
      participantId,
      cents: floor,
      remainder: exact - floor,
    };
  });

  let remainder = amountCents - allocations.reduce((sum, allocation) => sum + allocation.cents, 0);
  allocations
    .sort((left, right) => {
      if (right.remainder !== left.remainder) {
        return right.remainder - left.remainder;
      }

      return left.participantId.localeCompare(right.participantId);
    })
    .forEach((allocation) => {
      if (remainder > 0) {
        allocation.cents += 1;
        remainder -= 1;
      }
    });

  return {
    ...Object.fromEntries(Object.keys(weights).map((participantId) => [participantId, 0])),
    ...Object.fromEntries(allocations.map((allocation) => [allocation.participantId, allocation.cents])),
  };
}

export function calculateSplit(
  tab: TabRecord,
  participants: Participant[],
  items: ReceiptItem[],
  claims: ItemClaim[],
  paymentRequests: PaymentRequest[] = [],
): SplitSummary {
  const subtotals = emptyAmountMap(participants);
  const claimedItemIds = Object.fromEntries(participants.map((participant) => [participant.id, [] as string[]]));
  let unclaimedSubtotalCents = 0;

  for (const item of items) {
    const claimants = claims
      .filter((claim) => claim.itemId === item.id && subtotals[claim.participantId] !== undefined)
      .map((claim) => claim.participantId);
    const uniqueClaimants = [...new Set(claimants)];

    if (uniqueClaimants.length === 0) {
      unclaimedSubtotalCents += normalizeCents(item.totalPriceCents);
      continue;
    }

    const itemShares = splitEvenly(normalizeCents(item.totalPriceCents), uniqueClaimants);
    for (const [participantId, share] of Object.entries(itemShares)) {
      subtotals[participantId] += share;
      claimedItemIds[participantId].push(item.id);
    }
  }

  const sharedChargeCents =
    normalizeCents(tab.taxCents) + normalizeCents(tab.serviceChargeCents) + normalizeCents(tab.tipCents);
  const chargeAllocations = allocateProportionally(sharedChargeCents, subtotals);
  const requestByParticipant = new Map(paymentRequests.map((request) => [request.participantId, request]));

  const participantSplits = participants.map((participant) => {
    const itemSubtotalCents = subtotals[participant.id] ?? 0;
    const sharedChargeCentsForParticipant = chargeAllocations[participant.id] ?? 0;
    const request = requestByParticipant.get(participant.id);
    const paymentStatus: PaymentStatus = request?.status ?? "pending";

    return {
      participantId: participant.id,
      displayName: participant.displayName,
      itemSubtotalCents,
      sharedChargeCents: sharedChargeCentsForParticipant,
      totalCents: itemSubtotalCents + sharedChargeCentsForParticipant,
      paidCents: paymentStatus === "paid" ? request?.amountCents ?? 0 : 0,
      paymentStatus,
      itemIds: claimedItemIds[participant.id] ?? [],
    };
  });

  const claimedSubtotalCents = Object.values(subtotals).reduce((sum, value) => sum + value, 0);
  const assignedSharedChargeCents = Object.values(chargeAllocations).reduce((sum, value) => sum + value, 0);
  const assignedTotalCents = participantSplits.reduce((sum, participant) => sum + participant.totalCents, 0);
  const itemTotalCents = items.reduce((sum, item) => sum + normalizeCents(item.totalPriceCents), 0);

  return {
    participants: participantSplits,
    claimedSubtotalCents,
    unclaimedSubtotalCents,
    sharedChargeCents,
    assignedSharedChargeCents,
    assignedTotalCents,
    receiptTotalCents: itemTotalCents + sharedChargeCents,
  };
}
