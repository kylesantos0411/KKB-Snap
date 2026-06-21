import { useEffect, useState } from "react";
import * as ImagePicker from "expo-image-picker";
import { useRouter } from "expo-router";
import { ImagePlus, Save, WalletCards } from "lucide-react-native";
import { Image, Platform, StyleSheet, Text, View } from "react-native";
import { ScreenHeader } from "@/components/AppChrome";
import { Button, colors, Field, Panel, SectionTitle } from "@/components/KkbUi";
import { PhoneViewport } from "@/components/PhoneViewport";
import { useAuth } from "@/state/AuthProvider";
import { useKkbStore } from "@/state/KkbStore";
import { PaymentProvider } from "@/types/domain";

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

export default function SettingsScreen() {
  const router = useRouter();
  const { user } = useAuth();
  const { currentPaymentProfile, savePaymentProfile, uploadPaymentQr } = useKkbStore();
  const [provider, setProvider] = useState<PaymentProvider>(currentPaymentProfile?.provider ?? "gcash");
  const [accountHint, setAccountHint] = useState(currentPaymentProfile?.accountHint ?? "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const [message, setMessage] = useState<string>();

  useEffect(() => {
    if (currentPaymentProfile) {
      setProvider(currentPaymentProfile.provider);
      setAccountHint(currentPaymentProfile.accountHint ?? "");
    }
  }, [currentPaymentProfile]);

  async function pickQr() {
    let cleanup: (() => void) | undefined;
    try {
      setBusy(true);
      setError(undefined);
      setMessage(undefined);
      const uri = Platform.OS === "web"
        ? await selectQrImageOnWeb().then((selection) => {
            cleanup = selection?.cleanup;
            return selection?.uri;
          })
        : await ImagePicker.launchImageLibraryAsync({ mediaTypes: ["images"], quality: 0.9 })
            .then((result) => result.canceled ? undefined : result.assets[0]?.uri);
      if (!uri) {
        return;
      }
      await uploadPaymentQr(uri, provider, accountHint);
      setMessage("Wallet QR updated.");
    } catch (uploadError) {
      setError(uploadError instanceof Error ? uploadError.message : "Unable to upload QR");
    } finally {
      cleanup?.();
      setBusy(false);
    }
  }

  async function saveFallback() {
    try {
      setBusy(true);
      setError(undefined);
      setMessage(undefined);
      if (!user?.profile) {
        throw new Error("Host profile required");
      }
      await savePaymentProfile({
        id: currentPaymentProfile?.id ?? `profile-${user.id}`,
        userId: user.id,
        displayName: user.profile.displayName,
        provider,
        accountHint: accountHint.trim() || undefined,
        paymentUri: currentPaymentProfile?.paymentUri,
        qrImageUrl: currentPaymentProfile?.qrImageUrl,
        isDefault: true,
      });
      setMessage("Wallet fallback details saved.");
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : "Unable to save wallet details");
    } finally {
      setBusy(false);
    }
  }

  return (
    <PhoneViewport contentContainerStyle={styles.container}>
      <ScreenHeader
        onBack={() => router.replace("/dashboard")}
        onHome={() => router.replace("/dashboard")}
        title="Settings"
        subtitle="Wallet receive details"
      />
      <Panel>
        <SectionTitle kicker="Receive money" title="Your payment QR" />
        {currentPaymentProfile?.qrImageUrl ? (
          <Image source={{ uri: currentPaymentProfile.qrImageUrl }} style={styles.qrImage} />
        ) : (
          <View style={styles.emptyQr}>
            <WalletCards color={colors.green} size={34} />
            <Text style={styles.copy}>Add your real GCash or Maya receive QR before settling tabs.</Text>
          </View>
        )}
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
          placeholder="Example: 09XX XXX XXXX"
          value={accountHint}
        />
        <Text style={styles.copy}>
          Guests will see this as backup payment info if scanning the QR fails.
        </Text>
        <Button
          disabled={busy}
          icon={ImagePlus}
          label={currentPaymentProfile?.qrImageUrl ? "Update QR image" : "Upload QR image"}
          onPress={pickQr}
        />
        <Button disabled={busy} icon={Save} label="Save fallback details" onPress={saveFallback} tone="secondary" />
      </Panel>
      {message ? <Text style={styles.success}>{message}</Text> : null}
      {error ? <Text style={styles.error}>{error}</Text> : null}
    </PhoneViewport>
  );
}

const styles = StyleSheet.create({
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
  emptyQr: {
    alignItems: "center",
    backgroundColor: "#fffef9",
    borderColor: colors.border,
    borderRadius: 8,
    borderStyle: "dashed",
    borderWidth: 1,
    gap: 8,
    padding: 18,
  },
  error: {
    color: colors.coral,
    fontWeight: "700",
  },
  providerRow: {
    flexDirection: "row",
    gap: 8,
  },
  qrImage: {
    alignSelf: "center",
    borderRadius: 8,
    height: 220,
    width: 220,
  },
  success: {
    color: colors.green,
    fontWeight: "700",
  },
});
