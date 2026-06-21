import { useEffect } from "react";
import { useRouter } from "expo-router";
import { Camera, ChevronRight, ReceiptText, UsersRound, WalletCards } from "lucide-react-native";
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from "react-native";
import { Button, colors, Pill } from "@/components/KkbUi";
import { PhoneViewport } from "@/components/PhoneViewport";
import { useAuth } from "@/state/AuthProvider";
import { resolveLaunchRoute } from "@/lib/authFlow";

export default function EntryScreen() {
  const router = useRouter();
  const { status, user } = useAuth();

  useEffect(() => {
    const route = resolveLaunchRoute(status, user);
    if (route && route !== "/") {
      router.replace(route);
    }
  }, [router, status, user]);

  if (status === "loading" || status === "authenticated") {
    return (
      <PhoneViewport contentContainerStyle={styles.loading}>
        <ActivityIndicator color={colors.green} size="large" />
      </PhoneViewport>
    );
  }

  return (
    <PhoneViewport contentContainerStyle={styles.container}>
      <View style={styles.topRow}>
        <View style={styles.logo}>
          <ReceiptText color="#ffffff" size={24} />
        </View>
        <Text style={styles.brand}>KKB Snap</Text>
        <Pill label="Split smarter" tone="green" />
      </View>

      <View style={styles.hero}>
        <Text style={styles.eyebrow}>THE GROUP-TAB RECEIPT SPLITTER</Text>
        <Text style={styles.headline}>One receipt.{`\n`}Everyone's share.</Text>
        <Text style={styles.copy}>
          Scan the bill, let friends claim what they ate, and settle without the awkward math.
        </Text>
      </View>

      <View style={styles.illustration}>
        <View style={[styles.featureCard, styles.scanCard]}>
          <View style={styles.iconBubble}>
            <Camera color={colors.green} size={24} />
          </View>
          <Text style={styles.cardKicker}>01</Text>
          <Text style={styles.cardTitle}>Scan</Text>
          <Text style={styles.cardCopy}>Turn a receipt into editable items.</Text>
        </View>
        <View style={[styles.featureCard, styles.claimCard]}>
          <View style={[styles.iconBubble, styles.yellowBubble]}>
            <UsersRound color={colors.ink} size={24} />
          </View>
          <Text style={styles.cardKicker}>02</Text>
          <Text style={styles.cardTitle}>Claim</Text>
          <Text style={styles.cardCopy}>Friends tap their items live.</Text>
        </View>
        <View style={[styles.featureCard, styles.settleCard]}>
          <View style={[styles.iconBubble, styles.coralBubble]}>
            <WalletCards color="#ffffff" size={24} />
          </View>
          <Text style={styles.cardKicker}>03</Text>
          <Text style={styles.cardTitle}>Settle</Text>
          <Text style={styles.cardCopy}>See exact shares and payment status.</Text>
        </View>
      </View>

      <View style={styles.actions}>
        <Button
          icon={ChevronRight}
          label="Get started"
          onPress={() => router.push("/auth/email")}
        />
        <Button
          icon={UsersRound}
          label="Join a tab as guest"
          onPress={() => router.push("/join")}
          tone="secondary"
        />
        <Pressable
          accessibilityRole="button"
          onPress={() => router.push("/auth/email")}
          style={({ pressed }) => [styles.signInLink, pressed && styles.pressed]}
        >
          <Text style={styles.signInCopy}>Already a host?</Text>
          <Text style={styles.signInText}> Sign in</Text>
        </Pressable>
      </View>
    </PhoneViewport>
  );
}

const styles = StyleSheet.create({
  actions: {
    gap: 10,
    marginTop: "auto",
    paddingTop: 10,
  },
  brand: {
    color: colors.ink,
    flex: 1,
    fontSize: 20,
    fontWeight: "900",
  },
  cardCopy: {
    color: colors.muted,
    fontSize: 11,
    lineHeight: 15,
  },
  cardKicker: {
    color: colors.coral,
    fontSize: 10,
    fontWeight: "900",
  },
  cardTitle: {
    color: colors.ink,
    fontSize: 20,
    fontWeight: "900",
  },
  claimCard: {
    right: 8,
    top: 52,
  },
  container: {
    flexGrow: 1,
    gap: 20,
    padding: 22,
    paddingBottom: 28,
  },
  copy: {
    color: colors.muted,
    fontSize: 15,
    lineHeight: 22,
  },
  coralBubble: {
    backgroundColor: colors.coral,
  },
  eyebrow: {
    color: colors.green,
    fontSize: 11,
    fontWeight: "900",
    letterSpacing: 1.2,
  },
  featureCard: {
    backgroundColor: colors.paper,
    borderColor: colors.border,
    borderRadius: 18,
    borderWidth: 1,
    gap: 4,
    padding: 13,
    position: "absolute",
    shadowColor: "#26352f",
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.1,
    shadowRadius: 14,
    width: 122,
  },
  headline: {
    color: colors.ink,
    fontSize: 38,
    fontWeight: "900",
    letterSpacing: -1.2,
    lineHeight: 40,
  },
  hero: {
    gap: 10,
  },
  iconBubble: {
    alignItems: "center",
    alignSelf: "flex-start",
    backgroundColor: "#d9f2eb",
    borderRadius: 14,
    height: 46,
    justifyContent: "center",
    marginBottom: 5,
    width: 46,
  },
  illustration: {
    height: 230,
    position: "relative",
  },
  loading: {
    alignItems: "center",
    flexGrow: 1,
    justifyContent: "center",
  },
  logo: {
    alignItems: "center",
    backgroundColor: colors.green,
    borderRadius: 13,
    height: 44,
    justifyContent: "center",
    width: 44,
  },
  pressed: {
    opacity: 0.65,
  },
  scanCard: {
    left: 0,
    top: 18,
  },
  settleCard: {
    bottom: 4,
    left: 104,
  },
  signInCopy: {
    color: colors.muted,
    fontSize: 14,
    fontWeight: "700",
  },
  signInLink: {
    alignItems: "center",
    flexDirection: "row",
    justifyContent: "center",
    minHeight: 38,
  },
  signInText: {
    color: colors.coral,
    fontSize: 14,
    fontWeight: "900",
  },
  topRow: {
    alignItems: "center",
    flexDirection: "row",
    gap: 10,
  },
  yellowBubble: {
    backgroundColor: "#fbe8a0",
  },
});
