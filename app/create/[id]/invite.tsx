import { useLocalSearchParams, useRouter } from "expo-router";
import { ArrowRight, Share2 } from "lucide-react-native";
import QRCode from "react-native-qrcode-svg";
import { Share, StyleSheet, Text, View } from "react-native";
import { ScreenHeader, StepBar } from "@/components/AppChrome";
import { Button, colors, Panel, SectionTitle } from "@/components/KkbUi";
import { PhoneViewport } from "@/components/PhoneViewport";
import { useHostGate } from "@/hooks/useHostGate";
import { buildInviteLink } from "@/lib/qrPayload";
import { useKkbStore } from "@/state/KkbStore";

export default function InviteScreen() {
  const ready = useHostGate();
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { getTab } = useKkbStore();
  const tab = getTab(id);

  if (!ready || !tab) {
    return null;
  }

  return (
    <PhoneViewport contentContainerStyle={styles.container}>
      <ScreenHeader
        onBack={() => router.replace({ pathname: "/tab/[id]", params: { id } })}
        onHome={() => router.replace("/dashboard")}
        title="Invite friends"
        subtitle={tab.tab.merchantName}
      />
      <StepBar current={3} />
      <Panel>
        <SectionTitle kicker="Ready to claim" title="Scan or share this code" />
        <View style={styles.qrBox}>
          <QRCode backgroundColor="#fffaf0" color={colors.ink} size={190} value={buildInviteLink(tab.tab)} />
        </View>
        <Text style={styles.code}>{tab.tab.inviteCode}</Text>
        <Text style={styles.copy}>Friends see only the tab name and host until they enter their display name.</Text>
        <Button
          icon={Share2}
          label="Share invite"
          onPress={() => Share.share({ message: `Join ${tab.tab.merchantName} on KKB Snap: ${buildInviteLink(tab.tab)}` })}
          tone="secondary"
        />
      </Panel>
      <Button
        icon={ArrowRight}
        label="Open live tab"
        onPress={() => router.replace({ pathname: "/tab/[id]", params: { id } })}
      />
    </PhoneViewport>
  );
}

const styles = StyleSheet.create({
  code: {
    color: colors.ink,
    fontSize: 34,
    fontWeight: "900",
    textAlign: "center",
  },
  container: {
    gap: 18,
    padding: 20,
  },
  copy: {
    color: colors.muted,
    fontSize: 14,
    lineHeight: 20,
    textAlign: "center",
  },
  qrBox: {
    alignItems: "center",
    backgroundColor: "#ffffff",
    borderColor: colors.border,
    borderRadius: 8,
    borderWidth: 1,
    padding: 18,
  },
});
