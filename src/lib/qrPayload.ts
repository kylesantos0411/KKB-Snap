import * as Linking from "expo-linking";
import { PaymentProfile, TabRecord } from "@/types/domain";
import { centsToInput } from "./money";

export function buildInviteLink(tab: TabRecord): string {
  return Linking.createURL("/join", {
    queryParams: {
      invite: tab.inviteCode,
    },
  });
}

export function buildPaymentPayload(
  profile: PaymentProfile | undefined,
  tab: TabRecord,
  amountCents: number,
): string {
  if (profile?.paymentUri) {
    return profile.paymentUri;
  }

  const provider = profile?.provider?.toUpperCase() ?? "GCASH/MAYA";
  const recipient = profile?.displayName ?? "KKB Snap host";
  const accountHint = profile?.accountHint ? `\nAccount: ${profile.accountHint}` : "";

  return `${provider} payment request\nTo: ${recipient}${accountHint}\nAmount: PHP ${centsToInput(
    amountCents,
  )}\nTab: ${tab.inviteCode}`;
}
