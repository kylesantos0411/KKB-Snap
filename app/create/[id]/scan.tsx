import { useEffect, useRef, useState } from "react";
import * as ImagePicker from "expo-image-picker";
import { useLocalSearchParams, usePathname, useRouter } from "expo-router";
import { Camera, FileImage, ReceiptText, ScanText } from "lucide-react-native";
import { ActivityIndicator, StyleSheet, Text, View } from "react-native";
import { ScreenHeader, StepBar } from "@/components/AppChrome";
import { Button, colors, Panel, SectionTitle } from "@/components/KkbUi";
import { PhoneViewport } from "@/components/PhoneViewport";
import { useHostGate } from "@/hooks/useHostGate";
import { parseReceiptImage } from "@/lib/receiptOcr";
import { demoReceiptDraft } from "@/lib/sampleData";
import { useKkbStore } from "@/state/KkbStore";

export default function ScanReceiptScreen() {
  const ready = useHostGate();
  const router = useRouter();
  const pathname = usePathname();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { getTab, importReceiptDraft } = useKkbStore();
  const [busy, setBusy] = useState(false);
  const [processing, setProcessing] = useState(false);
  const [processingMessage, setProcessingMessage] = useState("Preparing your receipt...");
  const [error, setError] = useState<string>();
  const processingTimers = useRef<ReturnType<typeof setTimeout>[]>([]);
  const tab = getTab(id);

  useEffect(() => () => {
    processingTimers.current.forEach(clearTimeout);
  }, []);

  useEffect(() => {
    if (pathname === `/create/${id}/scan` && tab && tab.tab.status !== "draft") {
      router.replace({
        pathname: tab.tab.status === "open" ? "/tab/[id]" : "/tab/[id]/settle",
        params: { id },
      });
    }
  }, [id, pathname, router, tab]);

  if (!ready || !tab) {
    return null;
  }

  async function importImage(useCamera: boolean) {
    try {
      setBusy(true);
      setError(undefined);
      if (useCamera) {
        const permission = await ImagePicker.requestCameraPermissionsAsync();
        if (!permission.granted) {
          throw new Error("Camera permission is required");
        }
      }
      const result = useCamera
        ? await ImagePicker.launchCameraAsync({ quality: 0.9 })
        : await ImagePicker.launchImageLibraryAsync({ quality: 0.9 });
      if (result.canceled || !result.assets[0]?.uri) {
        return;
      }

      setProcessing(true);
      setProcessingMessage("Preparing your receipt...");
      processingTimers.current = [
        setTimeout(() => setProcessingMessage("Reading items and prices..."), 1400),
        setTimeout(() => setProcessingMessage("Checking totals and charges..."), 4000),
        setTimeout(() => setProcessingMessage("Almost done..."), 7000),
      ];

      await importReceiptDraft(id, await parseReceiptImage(result.assets[0].uri));
      router.push({ pathname: "/create/[id]/review", params: { id } });
    } catch (scanError) {
      setError(scanError instanceof Error ? scanError.message : "Receipt scan failed");
    } finally {
      processingTimers.current.forEach(clearTimeout);
      processingTimers.current = [];
      setProcessing(false);
      setBusy(false);
    }
  }

  async function useDemo() {
    setBusy(true);
    await importReceiptDraft(id, demoReceiptDraft);
    setBusy(false);
    router.push({ pathname: "/create/[id]/review", params: { id } });
  }

  return (
    <PhoneViewport contentContainerStyle={styles.container}>
      <ScreenHeader
        onBack={() => router.replace("/dashboard")}
        onHome={() => router.replace("/dashboard")}
        title="Create tab"
        subtitle="Start with the receipt"
      />
      <StepBar current={1} />
      {processing ? (
        <Panel>
          <View accessibilityLiveRegion="polite" style={styles.processing}>
            <View style={styles.processingIcon}>
              <ScanText color={colors.green} size={28} />
            </View>
            <ActivityIndicator color={colors.green} size="large" />
            <SectionTitle kicker="AI receipt scan" title="Processing your receipt" />
            <Text style={styles.processingMessage}>{processingMessage}</Text>
            <Text style={styles.processingHint}>
              This may take a few seconds. Keep KKB Snap open while we turn the photo into editable items.
            </Text>
          </View>
        </Panel>
      ) : (
        <Panel>
          <SectionTitle kicker="Receipt scan" title="How do you want to add it?" />
          <Text style={styles.copy}>Use a clear photo with the full receipt visible. You can correct every item next.</Text>
          <Button disabled={busy} icon={Camera} label="Take receipt photo" onPress={() => importImage(true)} />
          <Button disabled={busy} icon={FileImage} label="Choose from gallery" onPress={() => importImage(false)} tone="secondary" />
          <Button disabled={busy} icon={ReceiptText} label="Use demo receipt" onPress={useDemo} tone="quiet" />
          {error ? <Text style={styles.error}>{error}</Text> : null}
        </Panel>
      )}
    </PhoneViewport>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: 18,
    padding: 20,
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
  processing: {
    alignItems: "center",
    gap: 16,
    minHeight: 330,
    justifyContent: "center",
    paddingHorizontal: 12,
    paddingVertical: 28,
  },
  processingHint: {
    color: colors.muted,
    fontSize: 13,
    lineHeight: 19,
    textAlign: "center",
  },
  processingIcon: {
    alignItems: "center",
    backgroundColor: "#ccfbf1",
    borderRadius: 999,
    height: 58,
    justifyContent: "center",
    width: 58,
  },
  processingMessage: {
    color: colors.green,
    fontSize: 15,
    fontWeight: "800",
    textAlign: "center",
  },
});
