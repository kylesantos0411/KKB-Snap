import { useEffect, useState } from "react";
import { usePathname, useRouter } from "expo-router";
import { KeyRound, Mail, UserPlus, UsersRound } from "lucide-react-native";
import { StyleSheet, Text, View } from "react-native";
import { ScreenHeader } from "@/components/AppChrome";
import { Button, colors, Field, Panel, SectionTitle } from "@/components/KkbUi";
import { PhoneViewport } from "@/components/PhoneViewport";
import { useAuth } from "@/state/AuthProvider";

type AuthMode = "login" | "signup" | "code";

function authErrorMessage(error: unknown) {
  if (error && typeof error === "object" && "message" in error && typeof error.message === "string") {
    if (error.message.includes("rate limit")) {
      return "Too many email requests. Please wait before requesting another code, or log in with your password.";
    }
    if (error.message.includes("Error sending magic link email") || (error as any).name === "AuthRetryableFetchError") {
      return "Email delivery is not configured yet. Please try again shortly or use your password.";
    }
    return error.message;
  }
  if (error && typeof error === "object" && JSON.stringify(error) === "{}") {
    return "Email delivery is not configured yet. Please try again shortly or use your password.";
  }
  return error instanceof Error ? error.message : "Unable to continue";
}

export default function EmailScreen() {
  const router = useRouter();
  const pathname = usePathname();
  const { sendOtp, signInWithPassword, signUpWithPassword, status, user } = useAuth();
  const [mode, setMode] = useState<AuthMode>(status === "anonymous" ? "code" : "login");
  const [email, setEmail] = useState(user?.email ?? "");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();

  useEffect(() => {
    if (pathname === "/auth/email" && status === "authenticated") {
      router.replace(user?.profile ? "/dashboard" : "/onboarding");
    }
  }, [pathname, router, status, user?.profile]);

  async function submit() {
    try {
      setBusy(true);
      setError(undefined);
      if (mode === "login") {
        const nextUser = await signInWithPassword(email, password);
        router.replace(nextUser.profile ? "/dashboard" : "/onboarding");
        return;
      }
      if (mode === "signup") {
        if (password !== confirmPassword) {
          throw new Error("Passwords do not match");
        }
        const nextUser = await signUpWithPassword(email, password);
        router.replace(nextUser ? (nextUser.profile ? "/dashboard" : "/onboarding") : "/auth/verify");
        return;
      }
      await sendOtp(email);
      router.push("/auth/verify");
    } catch (submitError) {
      setError(authErrorMessage(submitError));
    } finally {
      setBusy(false);
    }
  }

  const isPasswordMode = mode !== "code";
  const submitDisabled = busy
    || !email.includes("@")
    || (isPasswordMode && password.length < 8)
    || (mode === "signup" && confirmPassword.length < 8);

  return (
    <PhoneViewport contentContainerStyle={styles.container}>
      <ScreenHeader
        onBack={() => router.replace(status === "anonymous" ? "/join" : "/")}
        title={status === "anonymous" ? "Become a host" : "Your KKB Snap account"}
        subtitle={status === "anonymous" ? "Keep your guest history" : "Create an account or sign in"}
      />
      {status !== "anonymous" ? (
        <View style={styles.modeRow}>
          <Button label="Log in" onPress={() => setMode("login")} tone={mode === "login" ? "primary" : "secondary"} />
          <Button label="Create account" onPress={() => setMode("signup")} tone={mode === "signup" ? "primary" : "secondary"} />
        </View>
      ) : null}
      <Panel>
        <SectionTitle
          kicker={mode === "signup" ? "New host" : mode === "login" ? "Welcome back" : "Email code"}
          title={
            mode === "signup"
              ? "Create your host account"
              : mode === "login"
                ? "Log in with your password"
                : "Continue with a six-digit code"
          }
        />
        <Field
          autoCapitalize="none"
          autoComplete="email"
          keyboardType="email-address"
          label="Email"
          onChangeText={setEmail}
          placeholder="you@example.com"
          value={email}
        />
        {isPasswordMode ? (
          <Field
            autoCapitalize="none"
            autoComplete={mode === "signup" ? "new-password" : "current-password"}
            label="Password"
            onChangeText={setPassword}
            placeholder="At least 8 characters"
            secureTextEntry
            value={password}
          />
        ) : null}
        {mode === "signup" ? (
          <Field
            autoCapitalize="none"
            autoComplete="new-password"
            label="Confirm password"
            onChangeText={setConfirmPassword}
            placeholder="Enter it again"
            secureTextEntry
            value={confirmPassword}
          />
        ) : null}
        <Button
          disabled={submitDisabled}
          icon={mode === "signup" ? UserPlus : mode === "login" ? KeyRound : Mail}
          label={mode === "signup" ? "Create account" : mode === "login" ? "Log in" : "Send code"}
          onPress={submit}
        />
        {status !== "anonymous" ? (
          <Button
            icon={Mail}
            label={mode === "code" ? "Use password instead" : "Use email code instead"}
            onPress={() => setMode(mode === "code" ? "login" : "code")}
            tone="quiet"
          />
        ) : null}
        {status !== "anonymous" && mode === "login" ? (
          <Button
            icon={KeyRound}
            label="Forgot password?"
            onPress={() => router.push("/auth/forgot")}
            tone="quiet"
          />
        ) : null}
        {error ? <Text style={styles.error}>{error}</Text> : null}
      </Panel>
      {status !== "anonymous" ? (
        <Panel>
          <SectionTitle kicker="Guest" title="Joining someone else's tab?" />
          <Text style={styles.copy}>You do not need an account to claim items and pay your share.</Text>
          <Button icon={UsersRound} label="Join as guest" onPress={() => router.replace("/join")} tone="secondary" />
        </Panel>
      ) : null}
    </PhoneViewport>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: 16,
    padding: 20,
  },
  copy: {
    color: colors.muted,
    fontSize: 14,
    lineHeight: 20,
  },
  error: {
    color: colors.coral,
    fontSize: 13,
    fontWeight: "700",
  },
  modeRow: {
    flexDirection: "row",
    gap: 8,
  },
});
