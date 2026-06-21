import { useState } from "react";
import { useRouter } from "expo-router";
import { KeyRound, Mail, RotateCcw } from "lucide-react-native";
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

export default function ForgotPasswordScreen() {
  const router = useRouter();
  const { confirmPasswordReset, pendingEmail, requestPasswordReset, resendAvailableAt, resendVerification } = useAuth();
  const [email, setEmail] = useState(pendingEmail ?? "");
  const [code, setCode] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [codeSent, setCodeSent] = useState(Boolean(pendingEmail));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const [sentMessage, setSentMessage] = useState<string>();

  async function sendCode() {
    try {
      setBusy(true);
      setError(undefined);
      await requestPasswordReset(email);
      setCodeSent(true);
      setSentMessage("Reset code sent. Check your email.");
    } catch (sendError) {
      setError(authErrorMessage(sendError, "Unable to send reset code"));
    } finally {
      setBusy(false);
    }
  }

  async function resendCode() {
    try {
      setBusy(true);
      setError(undefined);
      await resendVerification();
      setSentMessage("New reset code sent.");
    } catch (resendError) {
      setError(authErrorMessage(resendError, "Unable to resend reset code"));
    } finally {
      setBusy(false);
    }
  }

  async function resetPassword() {
    try {
      setBusy(true);
      setError(undefined);
      if (password !== confirmPassword) {
        throw new Error("Passwords do not match");
      }
      await confirmPasswordReset(code, password);
      router.replace("/auth/email");
    } catch (resetError) {
      setError(authErrorMessage(resetError, "Unable to reset password"));
    } finally {
      setBusy(false);
    }
  }

  const resendRemaining = Math.max(0, Math.ceil(((resendAvailableAt ?? 0) - Date.now()) / 1000));

  return (
    <PhoneViewport contentContainerStyle={styles.container}>
      <ScreenHeader
        onBack={() => router.replace("/auth/email")}
        title="Reset password"
        subtitle="Use a six-digit email code"
      />
      <Panel>
        <SectionTitle
          kicker={codeSent ? "Step 2" : "Forgot password"}
          title={codeSent ? "Enter code and new password" : "Send a reset code"}
        />
        {!isSupabaseConfigured ? <Pill label="Preview code: 123456" tone="yellow" /> : null}
        <Field
          autoCapitalize="none"
          autoComplete="email"
          editable={!codeSent}
          keyboardType="email-address"
          label="Email"
          onChangeText={setEmail}
          placeholder="you@example.com"
          value={email}
        />
        {codeSent ? (
          <>
            <Field
              keyboardType="number-pad"
              label="Reset code"
              maxLength={6}
              onChangeText={setCode}
              placeholder="000000"
              value={code}
            />
            <Field
              autoCapitalize="none"
              autoComplete="new-password"
              label="New password"
              onChangeText={setPassword}
              placeholder="At least 8 characters"
              secureTextEntry
              value={password}
            />
            <Field
              autoCapitalize="none"
              autoComplete="new-password"
              label="Confirm new password"
              onChangeText={setConfirmPassword}
              placeholder="Enter it again"
              secureTextEntry
              value={confirmPassword}
            />
            <Button
              disabled={busy || code.length !== 6 || password.length < 8 || confirmPassword.length < 8}
              icon={KeyRound}
              label="Reset password"
              onPress={resetPassword}
            />
            <Button
              disabled={busy || resendRemaining > 0}
              icon={RotateCcw}
              label={resendRemaining ? `Resend in ${resendRemaining}s` : "Resend code"}
              onPress={resendCode}
              tone="quiet"
            />
          </>
        ) : (
          <Button disabled={busy || !email.includes("@")} icon={Mail} label="Send reset code" onPress={sendCode} />
        )}
        {sentMessage ? <Text style={styles.success}>{sentMessage}</Text> : null}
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
  success: {
    color: colors.green,
    fontSize: 13,
    fontWeight: "700",
  },
});
