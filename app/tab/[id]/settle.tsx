import { useMemo, useState } from "react";
import * as ImagePicker from "expo-image-picker";
import { useLocalSearchParams, useRouter } from "expo-router";
import { Check, ImagePlus, RotateCcw, Send, WalletCards } from "lucide-react-native";
import QRCode from "react-native-qrcode-svg";
import { Image, Platform, StyleSheet, Text, View } from "react-native";
import { ScreenHeader } from "@/components/AppChrome";
import { Button, colors, Field, Panel, Pill, SectionTitle } from "@/components/KkbUi";
import { PhoneViewport } from "@/components/PhoneViewport";
import { useTabRealtime } from "@/hooks/useTabRealtime";
import { formatPeso } from "@/lib/money";
import { buildPaymentPayload } from "@/lib/qrPayload";
import { calculateSplit } from "@/lib/splitMath";
import { useAuth } from "@/state/AuthProvider";
import { useKkbStore } from "@/state/KkbStore";
import { PaymentProvider } from "@/types/domain";

export default function SettleScreen() {
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { user } = useAuth();
  const {
    activeParticipantIds,
    confirmPayment,
    getTab,
    markPaymentSent,
    reopenTab,
    uploadPaymentQr,
  } = useKkbStore();
  const tab = getTab(id);
  const [provider, setProvider] = useState<PaymentProvider>("gcash");
  const [accountHint, setAccountHint] = useState("");
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);

  useTabRealtime(id);

  const activeParticipantId = tab
    ? activeParticipantIds[id] ?? tab.participants.find((participant) => participant.userId === user?.id)?.id
    : undefined;
  const isHost = tab?.tab.createdByUserId === user?.id;
  const summary = useMemo(
    () => tab ? calculateSplit(tab.tab, tab.participants, tab.items, tab.claims, tab.paymentRequests) : undefined,
    [tab],
  );
  const activeRequest = tab?.paymentRequests.find((request) => request.participantId === activeParticipantId);
  const activeSplit = summary?.participants.find((participant) => participant.participantId === activeParticipantId);

  if (!tab || !summary) {
    return null;
  }

  function selectQrImageOnWeb() {
    return new Promise<{ uri: string; cleanup: () => void } | undefined>((resolve) => {
      const input = document.createElement("input");
      input.type = "file";
      input.accept = "image/png,image/jpeg,image/webp";
      input.style.display = "none";
      input.onchange = () => {
        const file = input.files?.[0];
        input.remove();
        if (!file) {
          resolve(undefined);
          return;
        }
        const uri = URL.createObjectURL(file);
        resolve({ uri, cleanup: () => URL.revokeObjectURL(uri) });
      };
      input.oncancel = () => {
        input.remove();
        resolve(undefined);
      };
      document.body.appendChild(input);
      input.click();
    });
  }

  async function uploadQr() {
    let cleanup: (() => void) | undefined;
    try {
      if (!tab) {
        throw new Error("Tab not found");
      }
      setBusy(true);
      setError(undefined);
      const uri = Platform.OS === "web"
        ? await selectQrImageOnWeb().then((selection) => {
            cleanup = selection?.cleanup;
            return selection?.uri;
          })
        : await ImagePicker.launchImageLibraryAsync({ mediaTypes: ["images"], quality: 0.9 })
            .then((result) => result.canceled ? undefined : result.assets[0]?.uri);
      if (uri) {
        await uploadPaymentQr(uri, provider, accountHint || tab.hostPaymentProfile?.accountHint);
      }
    } catch (uploadError) {
      setError(uploadError instanceof Error ? uploadError.message : "Unable to upload QR");
    } finally {
      cleanup?.();
      setBusy(false);
    }
  }

  async function reopen() {
    try {
      await reopenTab(id);
      router.replace({ pathname: "/tab/[id]", params: { id } });
    } catch (reopenError) {
      setError(reopenError instanceof Error ? reopenError.message : "Unable to reopen");
    }
  }

  const allPending = tab.paymentRequests.every((request) => request.status === "pending");

  return (
    <PhoneViewport contentContainerStyle={styles.container}>
      <ScreenHeader
        onBack={() => router.replace(isHost ? "/dashboard" : "/")}
        onHome={() => router.replace(isHost ? "/dashboard" : "/")}
        title={tab.tab.status === "settled" ? "Tab settled" : "Settle the tab"}
        subtitle={`${tab.tab.merchantName} · ${tab.tab.inviteCode}`}
      />
      <View style={styles.statusRow}>
        <Pill label={tab.tab.status} tone={tab.tab.status === "settled" ? "blue" : "yellow"} />
        <Text style={styles.statusText}>{tab.paymentRequests.filter((request) => request.status === "paid").length}/{tab.paymentRequests.length} confirmed</Text>
      </View>
      {isHost ? (
        <>
          <Panel>
            <SectionTitle kicker="Receive money" title="Your wallet QR" />
            {tab.hostPaymentProfile?.qrImageUrl ? (
              <Image source={{ uri: tab.hostPaymentProfile.qrImageUrl }} style={styles.qrImage} />
            ) : null}
            <Text style={styles.copy}>Upload or update the real receive QR from GCash or Maya. Only tab members can access it.</Text>
            <View style={styles.providerRow}>
              {(["gcash", "maya"] as PaymentProvider[]).map((option) => (
                <Button
                  key={option}
                  label={option === "gcash" ? "GCash" : "Maya"}
                  onPress={() => setProvider(option)}
                  tone={provider === option ? "primary" : "secondary"}
                />
              ))}
            </View>
            <Field
              label="Fallback account number or mobile"
              onChangeText={setAccountHint}
              placeholder={tab.hostPaymentProfile?.accountHint ?? "Example: 09XX XXX XXXX"}
              value={accountHint}
            />
            <Button
              disabled={busy}
              icon={ImagePlus}
              label={tab.hostPaymentProfile?.qrImageUrl ? "Update receive QR" : "Upload receive QR"}
              onPress={uploadQr}
            />
          </Panel>
          <Panel>
            <SectionTitle kicker="Payments" title="Confirm what arrived" />
            {tab.paymentRequests.length ? summary.participants.filter((participant) =>
              tab.paymentRequests.some((payment) => payment.participantId === participant.participantId),
            ).map((participant) => {
              const request = tab.paymentRequests.find((payment) => payment.participantId === participant.participantId);
              return (
                <View key={participant.participantId} style={styles.paymentRow}>
                  <View style={styles.paymentInfo}>
                    <Text style={styles.person}>{participant.displayName}</Text>
                    <Text style={styles.paymentMeta}>{request?.status ?? "pending"}</Text>
                  </View>
                  <Text style={styles.amount}>{formatPeso(participant.totalCents)}</Text>
                  <Button
                    disabled={request?.status !== "sent"}
                    icon={Check}
                    label={request?.status === "paid" ? "Paid" : "Confirm"}
                    onPress={() => confirmPayment(id, participant.participantId)}
                    tone={request?.status === "paid" ? "secondary" : "primary"}
                  />
                </View>
              );
            }) : <Text style={styles.copy}>No guest payments are due.</Text>}
          </Panel>
          {tab.tab.status !== "settled" && allPending ? (
            <Button icon={RotateCcw} label="Reopen claims" onPress={reopen} tone="secondary" />
          ) : null}
        </>
      ) : (
        <>
          <Panel>
            <SectionTitle kicker="You owe" title={formatPeso(activeSplit?.totalCents ?? 0)} />
            {tab.hostPaymentProfile?.qrImageUrl ? (
              <Image source={{ uri: tab.hostPaymentProfile.qrImageUrl }} style={styles.qrImage} />
            ) : tab.hostPaymentProfile?.paymentUri ? (
              <View style={styles.qrBox}>
                <QRCode
                  backgroundColor="#fffaf0"
                  color={colors.ink}
                  size={190}
                  value={buildPaymentPayload(tab.hostPaymentProfile, tab.tab, activeSplit?.totalCents ?? 0)}
                />
              </View>
            ) : (
              <Text style={styles.copy}>The host is still adding their receive QR.</Text>
            )}
            {tab.hostPaymentProfile?.accountHint ? (
              <View style={styles.fallbackBox}>
                <Text style={styles.fallbackLabel}>Backup account details</Text>
                <Text style={styles.fallbackValue}>{tab.hostPaymentProfile.accountHint}</Text>
              </View>
            ) : null}
            <Text style={styles.copy}>Pay using your wallet, then tell the host you sent it.</Text>
            <Button
              disabled={!activeRequest || activeRequest.status !== "pending"}
              icon={Send}
              label={activeRequest?.status === "sent" ? "Payment sent" : activeRequest?.status === "paid" ? "Confirmed paid" : "I sent the payment"}
              onPress={() => activeParticipantId && markPaymentSent(id, activeParticipantId)}
            />
          </Panel>
        </>
      )}
      {tab.tab.status === "settled" ? (
        <Panel>
          <WalletCards color={colors.green} size={28} />
          <SectionTitle title="Everyone is settled" />
          <Text style={styles.copy}>All payments were confirmed by the host.</Text>
        </Panel>
      ) : null}
      {error ? <Text style={styles.error}>{error}</Text> : null}
    </PhoneViewport>
  );
}

const styles = StyleSheet.create({
  amount: {
    color: colors.ink,
    fontSize: 15,
    fontWeight: "900",
  },
  container: {
    gap: 16,
    padding: 20,
    paddingBottom: 34,
  },
  copy: {
    color: colors.muted,
    fontSize: 14,
    lineHeight: 20,
  },
  error: {
    color: colors.coral,
    fontWeight: "700",
  },
  fallbackBox: {
    backgroundColor: "#fffef9",
    borderColor: colors.border,
    borderRadius: 8,
    borderWidth: 1,
    gap: 4,
    padding: 12,
  },
  fallbackLabel: {
    color: colors.muted,
    fontSize: 12,
    fontWeight: "800",
    textTransform: "uppercase",
  },
  fallbackValue: {
    color: colors.ink,
    fontSize: 16,
    fontWeight: "900",
  },
  paymentInfo: {
    flex: 1,
  },
  paymentMeta: {
    color: colors.muted,
    fontSize: 12,
    fontWeight: "800",
    textTransform: "uppercase",
  },
  paymentRow: {
    alignItems: "center",
    backgroundColor: "#fffef9",
    borderColor: colors.border,
    borderRadius: 8,
    borderWidth: 1,
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
    padding: 10,
  },
  person: {
    color: colors.ink,
    fontSize: 15,
    fontWeight: "900",
  },
  providerRow: {
    flexDirection: "row",
    gap: 8,
  },
  qrBox: {
    alignItems: "center",
  },
  qrImage: {
    alignSelf: "center",
    borderRadius: 8,
    height: 220,
    width: 220,
  },
  statusRow: {
    alignItems: "center",
    flexDirection: "row",
    justifyContent: "space-between",
  },
  statusText: {
    color: colors.muted,
    fontSize: 13,
    fontWeight: "800",
  },
});
