import { useRouter } from "expo-router";
import { ArrowLeft, House, ReceiptText } from "lucide-react-native";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { colors, Pill } from "./KkbUi";

export function BrandHeader({ badge }: { badge?: string }) {
  return (
    <View style={styles.brandRow}>
      <View style={styles.logo}>
        <ReceiptText color="#ffffff" size={24} />
      </View>
      <View style={styles.brandText}>
        <Text style={styles.brandName}>KKB Snap</Text>
        <Text style={styles.tagline}>Scan. Claim. Settle.</Text>
      </View>
      {badge ? <Pill label={badge} tone="green" /> : null}
    </View>
  );
}

export function ScreenHeader({
  title,
  subtitle,
  back = true,
  onBack,
  onHome,
}: {
  title: string;
  subtitle?: string;
  back?: boolean;
  onBack?: () => void;
  onHome?: () => void;
}) {
  const router = useRouter();
  return (
    <View style={styles.screenHeader}>
      {back ? (
        <Pressable
          accessibilityLabel="Back"
          accessibilityRole="button"
          onPress={onBack ?? (() => router.back())}
          style={styles.back}
        >
          <ArrowLeft color={colors.ink} size={20} />
        </Pressable>
      ) : null}
      <View style={styles.screenText}>
        <Text style={styles.screenTitle}>{title}</Text>
        {subtitle ? <Text style={styles.screenSubtitle}>{subtitle}</Text> : null}
      </View>
      {onHome ? (
        <Pressable accessibilityLabel="Home" accessibilityRole="button" onPress={onHome} style={styles.back}>
          <House color={colors.ink} size={20} />
        </Pressable>
      ) : null}
    </View>
  );
}

export function StepBar({ current }: { current: 1 | 2 | 3 }) {
  return (
    <View style={styles.stepRow}>
      {["Scan", "Review", "Invite"].map((label, index) => {
        const active = index + 1 <= current;
        return (
          <View key={label} style={styles.stepItem}>
            <View style={[styles.stepDot, active && styles.stepDotActive]}>
              <Text style={[styles.stepNumber, active && styles.stepNumberActive]}>{index + 1}</Text>
            </View>
            <Text style={[styles.stepLabel, active && styles.stepLabelActive]}>{label}</Text>
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  back: {
    alignItems: "center",
    backgroundColor: "#fffef9",
    borderColor: colors.border,
    borderRadius: 8,
    borderWidth: 1,
    height: 42,
    justifyContent: "center",
    width: 42,
  },
  brandName: {
    color: colors.ink,
    fontSize: 27,
    fontWeight: "900",
  },
  brandRow: {
    alignItems: "center",
    flexDirection: "row",
    gap: 12,
  },
  brandText: {
    flex: 1,
  },
  logo: {
    alignItems: "center",
    backgroundColor: colors.green,
    borderRadius: 8,
    height: 48,
    justifyContent: "center",
    width: 48,
  },
  screenHeader: {
    alignItems: "center",
    flexDirection: "row",
    gap: 12,
  },
  screenSubtitle: {
    color: colors.muted,
    fontSize: 13,
    fontWeight: "700",
  },
  screenText: {
    flex: 1,
  },
  screenTitle: {
    color: colors.ink,
    fontSize: 23,
    fontWeight: "900",
  },
  stepDot: {
    alignItems: "center",
    backgroundColor: "#e7e0d5",
    borderRadius: 999,
    height: 28,
    justifyContent: "center",
    width: 28,
  },
  stepDotActive: {
    backgroundColor: colors.green,
  },
  stepItem: {
    alignItems: "center",
    flex: 1,
    gap: 5,
  },
  stepLabel: {
    color: colors.muted,
    fontSize: 12,
    fontWeight: "800",
  },
  stepLabelActive: {
    color: colors.ink,
  },
  stepNumber: {
    color: colors.muted,
    fontSize: 12,
    fontWeight: "900",
  },
  stepNumberActive: {
    color: "#ffffff",
  },
  stepRow: {
    flexDirection: "row",
  },
  tagline: {
    color: colors.muted,
    fontSize: 12,
    fontWeight: "700",
  },
});
