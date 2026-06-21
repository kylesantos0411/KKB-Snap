import { useEffect, useState } from "react";
import { usePathname, useRouter } from "expo-router";
import { UserRoundCheck } from "lucide-react-native";
import { StyleSheet, Text } from "react-native";
import { BrandHeader } from "@/components/AppChrome";
import { Button, colors, Field, Panel, SectionTitle } from "@/components/KkbUi";
import { PhoneViewport } from "@/components/PhoneViewport";
import { useAuth } from "@/state/AuthProvider";

export default function OnboardingScreen() {
  const router = useRouter();
  const pathname = usePathname();
  const { status, updateProfile, user } = useAuth();
  const [displayName, setDisplayName] = useState(user?.profile?.displayName ?? "");
  const [error, setError] = useState<string>();

  useEffect(() => {
    if (pathname !== "/onboarding") {
      return;
    }
    if (status !== "loading" && status !== "authenticated") {
      router.replace("/");
    }
    if (user?.profile) {
      router.replace("/dashboard");
    }
  }, [pathname, router, status, user?.profile]);

  async function complete() {
    try {
      setError(undefined);
      await updateProfile(displayName);
      router.replace("/dashboard");
    } catch (profileError) {
      setError(profileError instanceof Error ? profileError.message : "Unable to save profile");
    }
  }

  return (
    <PhoneViewport contentContainerStyle={styles.container}>
      <BrandHeader badge="Host" />
      <Panel>
        <SectionTitle kicker="One-time setup" title="How should friends see you?" />
        <Text style={styles.copy}>Use a familiar name. You can change it later in your dashboard.</Text>
        <Field autoCapitalize="words" label="Display name" onChangeText={setDisplayName} value={displayName} />
        <Button
          disabled={!displayName.trim()}
          icon={UserRoundCheck}
          label="Finish setup"
          onPress={complete}
        />
        {error ? <Text style={styles.error}>{error}</Text> : null}
      </Panel>
    </PhoneViewport>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: 24,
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
});
