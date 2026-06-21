import { ComponentType, PropsWithChildren } from "react";
import { Pressable, StyleSheet, Text, TextInput, TextInputProps, View } from "react-native";

export const colors = {
  background: "#f7f3eb",
  border: "#d8d0c3",
  coral: "#d14f3f",
  green: "#0f766e",
  ink: "#1e2521",
  muted: "#6d716b",
  paper: "#fffaf0",
  yellow: "#f4c542",
  blue: "#2563eb",
};

interface ButtonProps {
  disabled?: boolean;
  icon?: ComponentType<{ color: string; size: number }>;
  label: string;
  onPress: () => void;
  tone?: "primary" | "secondary" | "quiet" | "danger";
}

export function Button({ disabled, icon: Icon, label, onPress, tone = "primary" }: ButtonProps) {
  const isPrimary = tone === "primary";
  const foreground = isPrimary ? "#ffffff" : tone === "danger" ? colors.coral : colors.ink;

  return (
    <Pressable
      accessibilityRole="button"
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.button,
        isPrimary && styles.primaryButton,
        tone === "secondary" && styles.secondaryButton,
        tone === "quiet" && styles.quietButton,
        tone === "danger" && styles.dangerButton,
        disabled && styles.disabled,
        pressed && !disabled && styles.pressed,
      ]}
    >
      {Icon ? <Icon color={foreground} size={18} /> : null}
      <Text style={[styles.buttonText, { color: foreground }]} numberOfLines={1}>
        {label}
      </Text>
    </Pressable>
  );
}

export function Panel({ children }: PropsWithChildren) {
  return <View style={styles.panel}>{children}</View>;
}

export function SectionTitle({ kicker, title }: { kicker?: string; title: string }) {
  return (
    <View style={styles.titleBlock}>
      {kicker ? <Text style={styles.kicker}>{kicker}</Text> : null}
      <Text style={styles.sectionTitle}>{title}</Text>
    </View>
  );
}

export function Field({ label, ...props }: TextInputProps & { label: string }) {
  return (
    <View style={styles.field}>
      <Text style={styles.label}>{label}</Text>
      <TextInput
        placeholderTextColor="#9a9387"
        {...props}
        style={[styles.input, props.multiline && styles.multilineInput, props.style]}
      />
    </View>
  );
}

export function Pill({ label, tone = "neutral" }: { label: string; tone?: "green" | "blue" | "neutral" | "yellow" }) {
  return (
    <View
      style={[
        styles.pill,
        tone === "green" && styles.greenPill,
        tone === "blue" && styles.bluePill,
        tone === "yellow" && styles.yellowPill,
      ]}
    >
      <Text style={styles.pillText}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  bluePill: {
    backgroundColor: "#dbeafe",
  },
  button: {
    alignItems: "center",
    borderRadius: 8,
    flexDirection: "row",
    gap: 8,
    justifyContent: "center",
    minHeight: 46,
    paddingHorizontal: 14,
  },
  buttonText: {
    fontSize: 15,
    fontWeight: "800",
  },
  dangerButton: {
    backgroundColor: "#fee2df",
    borderColor: "#f1afa8",
    borderWidth: 1,
  },
  disabled: {
    opacity: 0.45,
  },
  field: {
    gap: 7,
  },
  greenPill: {
    backgroundColor: "#ccfbf1",
  },
  input: {
    backgroundColor: "#fffef9",
    borderColor: colors.border,
    borderRadius: 8,
    borderWidth: 1,
    color: colors.ink,
    fontSize: 16,
    minHeight: 46,
    paddingHorizontal: 12,
  },
  kicker: {
    color: colors.coral,
    fontSize: 12,
    fontWeight: "900",
    letterSpacing: 0,
    textTransform: "uppercase",
  },
  label: {
    color: colors.muted,
    fontSize: 12,
    fontWeight: "800",
    letterSpacing: 0,
    textTransform: "uppercase",
  },
  multilineInput: {
    minHeight: 72,
    paddingTop: 12,
    textAlignVertical: "top",
  },
  panel: {
    backgroundColor: colors.paper,
    borderColor: colors.border,
    borderRadius: 8,
    borderWidth: 1,
    gap: 14,
    padding: 16,
  },
  pill: {
    alignSelf: "flex-start",
    backgroundColor: "#ece6d9",
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  pillText: {
    color: colors.ink,
    fontSize: 12,
    fontWeight: "800",
  },
  pressed: {
    opacity: 0.72,
  },
  primaryButton: {
    backgroundColor: colors.green,
  },
  quietButton: {
    backgroundColor: "transparent",
  },
  secondaryButton: {
    backgroundColor: "#fffef9",
    borderColor: colors.border,
    borderWidth: 1,
  },
  sectionTitle: {
    color: colors.ink,
    fontSize: 20,
    fontWeight: "900",
    letterSpacing: 0,
  },
  titleBlock: {
    gap: 3,
  },
  yellowPill: {
    backgroundColor: "#fef3c7",
  },
});
