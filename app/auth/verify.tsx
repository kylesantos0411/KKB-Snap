import { useEffect, useState } from "react";
import { usePathname, useRouter } from "expo-router";
import { KeyRound, RotateCcw } from "lucide-react-native";
import { StyleSheet, Text } from "react-native";
import { ScreenHeader } from "@/components/AppChrome";
import { Button, colors, Field, Panel, Pill, SectionTitle } from "@/components/KkbUi";
import { PhoneViewport } from "@/components/PhoneViewport";
import { isSupabaseConfigured } from "@/lib/supabase";
import { useAuth } from "@/state/AuthProvider";

function authErrorMessage(error: unknown, fallback: string) {
  if (error && typeof error === "object" && "message" in error && typeof error.message === "string") {
    if (error.message.includes("rate limit")) {
      return "Too many email requests. Please wait before requesting another code.";
    }
    if (error.message.includes("Error sending magic link email") || (error as any).name === "AuthRetryableFetchError") {
      return "Email delivery is not configured yet. Please try again shortly.";
    }
    return error.message;
  }
  return error instanceof Error ? error.message : fallback;
}

export default function VerifyScreen() {
  const router = useRouter();
  const pathname = usePathname();
  const {
    pendingEmail,
    pendingVerification,
    resendAvailableAt,
    resendVerification,
    status,
    user,
    verifyOtp,
  } = useAuth();
  const [code, setCode] = useState("");
  const [now, setNow] = useState(Date.now());
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();

  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    if (pathname === "/auth/verify" && status === "authenticated") {
      router.replace(user?.profile ? "/dashboard" : "/onboarding");
    }
  }, [pathname, router, status, user?.profile]);

  const remaining = Math.max(0, Math.ceil(((resendAvailableAt ?? 0) - now) / 1000));

  async function verify() {
    try {
      setBusy(true);
      setError(undefined);
      const nextUser = await verifyOtp(code);
      router.replace(nextUser.profile ? "/dashboard" : "/onboarding");
    } catch (verifyError) {
      setError(authErrorMessage(verifyError, "Invalid code"));
    } finally {
      setBusy(false);
    }
  }

  async function resend() {
    if (pendingEmail && remaining === 0) {
      try {
        setBusy(true);
        setError(undefined);
        await resendVerification();
        setNow(Date.now());
      } catch (resendError) {
        setError(authErrorMessage(resendError, "Unable to resend code"));
      } finally {
        setBusy(false);
      }
    }
  }

  const isSignup = pendingVerification === "signup";

  return (
    <PhoneViewport contentContainerStyle={styles.container}>
      <ScreenHeader
        onBack={() => router.replace("/auth/email")}
        title="Check your email"
        subtitle={pendingEmail ?? "Request a new code"}
      />
      <Panel>
        <SectionTitle
          kicker={isSignup ? "Confirm account" : "Step 2"}
          title={isSignup ? "Verify your new account" : "Enter the six-digit code"}
        />
        {!isSupabaseConfigured ? <Pill label="Preview code: 123456" tone="yellow" /> : null}
        <Field
          keyboardType="number-pad"
          label="Verification code"
          maxLength={6}
          onChangeText={setCode}
          placeholder="000000"
          value={code}
        />
        <Button disabled={busy || code.length !== 6} icon={KeyRound} label="Verify and continue" onPress={verify} />
        <Button
          disabled={busy || !pendingEmail || remaining > 0}
          icon={RotateCcw}
          label={remaining ? `Resend in ${remaining}s` : "Resend code"}
          onPress={resend}
          tone="quiet"
        />
        {error ? <Text style={styles.error}>{error}</Text> : null}
      </Panel>
    </PhoneViewport>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: 18,
    padding: 20,
  },
  error: {
    color: colors.coral,
    fontSize: 13,
    fontWeight: "700",
  },
});
