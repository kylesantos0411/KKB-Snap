import AsyncStorage from "@react-native-async-storage/async-storage";
import { Session, User } from "@supabase/supabase-js";
import { createContext, PropsWithChildren, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { AppUser, AuthStatus, Profile } from "@/types/domain";
import { randomId } from "@/lib/ids";
import { isSupabaseConfigured, supabase } from "@/lib/supabase";
import { validateDevOtp } from "@/lib/authFlow";

const devUserKey = "kkb-snap-dev-user";
const pendingEmailKey = "kkb-snap-pending-email";
const pendingVerificationKey = "kkb-snap-pending-verification";

type PendingVerification = "otp" | "signup" | "email_change" | "recovery";

interface AuthContextValue {
  pendingEmail?: string;
  pendingVerification?: PendingVerification;
  resendAvailableAt?: number;
  confirmPasswordReset: (code: string, password: string) => Promise<void>;
  requestPasswordReset: (email: string) => Promise<void>;
  resendVerification: () => Promise<void>;
  sendOtp: (email: string) => Promise<void>;
  signInWithPassword: (email: string, password: string) => Promise<AppUser>;
  signOut: () => Promise<void>;
  signUpWithPassword: (email: string, password: string) => Promise<AppUser | undefined>;
  startGuestSession: (displayName: string) => Promise<AppUser>;
  status: AuthStatus;
  updateProfile: (displayName: string) => Promise<Profile>;
  user?: AppUser;
  verifyOtp: (code: string) => Promise<AppUser>;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

function isAnonymousUser(user: User) {
  return Boolean(user.is_anonymous ?? user.app_metadata?.provider === "anonymous");
}

async function fetchProfile(userId: string): Promise<Profile | undefined> {
  if (!supabase) {
    return undefined;
  }

  const result = await supabase.from("profiles").select("*").eq("user_id", userId).maybeSingle();
  if (!result.data) {
    return undefined;
  }

  return {
    userId: result.data.user_id,
    displayName: result.data.display_name,
    createdAt: result.data.created_at,
    updatedAt: result.data.updated_at,
  };
}

async function mapSession(session: Session | null): Promise<AppUser | undefined> {
  if (!session) {
    return undefined;
  }

  const anonymous = isAnonymousUser(session.user);
  return {
    id: session.user.id,
    email: session.user.email,
    isAnonymous: anonymous,
    profile: anonymous ? undefined : await fetchProfile(session.user.id),
  };
}

export function AuthProvider({ children }: PropsWithChildren) {
  const [status, setStatus] = useState<AuthStatus>("loading");
  const [user, setUser] = useState<AppUser>();
  const [pendingEmail, setPendingEmail] = useState<string>();
  const [pendingVerification, setPendingVerification] = useState<PendingVerification>();
  const [resendAvailableAt, setResendAvailableAt] = useState<number>();

  const applyUser = useCallback((nextUser: AppUser | undefined) => {
    setUser(nextUser);
    setStatus(nextUser ? (nextUser.isAnonymous ? "anonymous" : "authenticated") : "signedOut");
  }, []);

  useEffect(() => {
    let mounted = true;

    async function restore() {
      const storedPendingEmail = await AsyncStorage.getItem(pendingEmailKey);
      const storedPendingVerification = await AsyncStorage.getItem(pendingVerificationKey);
      if (mounted && storedPendingEmail) {
        setPendingEmail(storedPendingEmail);
      }
      if (mounted && storedPendingVerification) {
        setPendingVerification(storedPendingVerification as PendingVerification);
      }

      if (!supabase) {
        const stored = await AsyncStorage.getItem(devUserKey);
        if (mounted) {
          applyUser(stored ? (JSON.parse(stored) as AppUser) : undefined);
        }
        return;
      }

      const sessionResult = await supabase.auth.getSession();
      if (mounted) {
        applyUser(await mapSession(sessionResult.data.session));
      }
    }

    restore().catch(() => {
      if (mounted) {
        applyUser(undefined);
      }
    });

    const subscription = supabase?.auth.onAuthStateChange((_event, session) => {
      setTimeout(() => {
        mapSession(session).then(applyUser).catch(() => applyUser(undefined));
      }, 0);
    });

    return () => {
      mounted = false;
      subscription?.data.subscription.unsubscribe();
    };
  }, [applyUser]);

  const sendOtp = useCallback(
    async (email: string) => {
      const normalizedEmail = email.trim().toLowerCase();
      if (!normalizedEmail) {
        throw new Error("Enter a valid email address");
      }

      if (supabase) {
        if (status === "anonymous") {
          const result = await supabase.auth.updateUser({ email: normalizedEmail });
          if (result.error) {
            throw result.error;
          }
        } else {
          const result = await supabase.auth.signInWithOtp({
            email: normalizedEmail,
            options: { shouldCreateUser: false },
          });
          if (result.error) {
            throw result.error;
          }
        }
      }

      setPendingEmail(normalizedEmail);
      const nextVerification = status === "anonymous" ? "email_change" : "otp";
      setPendingVerification(nextVerification);
      setResendAvailableAt(Date.now() + 60_000);
      await Promise.all([
        AsyncStorage.setItem(pendingEmailKey, normalizedEmail),
        AsyncStorage.setItem(pendingVerificationKey, nextVerification),
      ]);
    },
    [status],
  );

  const signInWithPassword = useCallback(async (email: string, password: string) => {
    const normalizedEmail = email.trim().toLowerCase();
    if (!normalizedEmail || !password) {
      throw new Error("Enter your email and password");
    }

    if (supabase) {
      const result = await supabase.auth.signInWithPassword({ email: normalizedEmail, password });
      if (result.error) {
        throw result.error;
      }
      const nextUser = await mapSession(result.data.session);
      if (!nextUser) {
        throw new Error("Unable to start your session");
      }
      applyUser(nextUser);
      return nextUser;
    }

    const stored = await AsyncStorage.getItem(devUserKey);
    const nextUser = stored ? (JSON.parse(stored) as AppUser) : undefined;
    if (!nextUser || nextUser.email !== normalizedEmail || password !== "password123") {
      throw new Error("Use password123 in preview mode");
    }
    applyUser(nextUser);
    return nextUser;
  }, [applyUser]);

  const requestPasswordReset = useCallback(async (email: string) => {
    const normalizedEmail = email.trim().toLowerCase();
    if (!normalizedEmail) {
      throw new Error("Enter a valid email address");
    }

    if (supabase) {
      const result = await supabase.auth.resetPasswordForEmail(normalizedEmail);
      if (result.error) {
        throw result.error;
      }
    }

    setPendingEmail(normalizedEmail);
    setPendingVerification("recovery");
    setResendAvailableAt(Date.now() + 60_000);
    await Promise.all([
      AsyncStorage.setItem(pendingEmailKey, normalizedEmail),
      AsyncStorage.setItem(pendingVerificationKey, "recovery"),
    ]);
  }, []);

  const signUpWithPassword = useCallback(async (email: string, password: string) => {
    const normalizedEmail = email.trim().toLowerCase();
    if (!normalizedEmail || password.length < 8) {
      throw new Error("Use a valid email and at least 8 password characters");
    }

    if (supabase) {
      const result = await supabase.auth.signUp({ email: normalizedEmail, password });
      if (result.error) {
        throw result.error;
      }
      if (result.data.user && result.data.user.identities?.length === 0) {
        throw new Error("An account already exists for this email. Choose Log in or Use email code instead.");
      }
      if (result.data.session) {
        const nextUser = await mapSession(result.data.session);
        if (!nextUser) {
          throw new Error("Unable to start your session");
        }
        applyUser(nextUser);
        return nextUser;
      }
    }

    setPendingEmail(normalizedEmail);
    setPendingVerification("signup");
    setResendAvailableAt(Date.now() + 60_000);
    await Promise.all([
      AsyncStorage.setItem(pendingEmailKey, normalizedEmail),
      AsyncStorage.setItem(pendingVerificationKey, "signup"),
    ]);
    return undefined;
  }, [applyUser]);

  const resendVerification = useCallback(async () => {
    if (!pendingEmail || !pendingVerification) {
      throw new Error("Request a new code");
    }
    if (supabase) {
      const result = pendingVerification === "signup"
        ? await supabase.auth.resend({ type: "signup", email: pendingEmail })
          : pendingVerification === "email_change"
            ? await supabase.auth.resend({ type: "email_change", email: pendingEmail })
            : pendingVerification === "recovery"
              ? await supabase.auth.resetPasswordForEmail(pendingEmail)
            : await supabase.auth.signInWithOtp({
                email: pendingEmail,
                options: { shouldCreateUser: false },
              });
      if (result.error) {
        throw result.error;
      }
    }
    setResendAvailableAt(Date.now() + 60_000);
  }, [pendingEmail, pendingVerification]);

  const verifyOtp = useCallback(
    async (code: string) => {
      if (!pendingEmail) {
        throw new Error("Request a new code");
      }

      if (supabase) {
        const type = pendingVerification === "signup"
          ? "signup"
          : pendingVerification === "email_change" || status === "anonymous"
            ? "email_change"
            : "email";
        const result = await supabase.auth.verifyOtp({
          email: pendingEmail,
          token: code,
          type,
        });
        if (result.error) {
          throw result.error;
        }
        const nextUser = await mapSession(result.data.session);
        if (!nextUser) {
          throw new Error("Unable to verify your account");
        }
        applyUser(nextUser);
        await Promise.all([
          AsyncStorage.removeItem(pendingEmailKey),
          AsyncStorage.removeItem(pendingVerificationKey),
        ]);
        setPendingEmail(undefined);
        setPendingVerification(undefined);
        return nextUser;
      } else {
        if (!validateDevOtp(code)) {
          throw new Error("Use 123456 in preview mode");
        }

        const nextUser: AppUser = {
          id: user?.id ?? randomId("user"),
          email: pendingEmail,
          isAnonymous: false,
          profile: user?.profile,
        };
        await AsyncStorage.setItem(devUserKey, JSON.stringify(nextUser));
        applyUser(nextUser);
        await Promise.all([
          AsyncStorage.removeItem(pendingEmailKey),
          AsyncStorage.removeItem(pendingVerificationKey),
        ]);
        setPendingEmail(undefined);
        setPendingVerification(undefined);
        return nextUser;
      }
    },
    [applyUser, pendingEmail, pendingVerification, status, user],
  );

  const confirmPasswordReset = useCallback(
    async (code: string, password: string) => {
      if (!pendingEmail || pendingVerification !== "recovery") {
        throw new Error("Request a new reset code");
      }
      if (password.length < 8) {
        throw new Error("Use at least 8 password characters");
      }

      if (supabase) {
        const verified = await supabase.auth.verifyOtp({
          email: pendingEmail,
          token: code,
          type: "recovery",
        });
        if (verified.error) {
          throw verified.error;
        }
        const updated = await supabase.auth.updateUser({ password });
        if (updated.error) {
          throw updated.error;
        }
        await supabase.auth.signOut();
      } else {
        if (!validateDevOtp(code)) {
          throw new Error("Use 123456 in preview mode");
        }
        const stored = await AsyncStorage.getItem(devUserKey);
        const nextUser = stored ? (JSON.parse(stored) as AppUser) : undefined;
        if (!nextUser || nextUser.email !== pendingEmail) {
          throw new Error("Preview account not found");
        }
      }

      await Promise.all([
        AsyncStorage.removeItem(pendingEmailKey),
        AsyncStorage.removeItem(pendingVerificationKey),
      ]);
      setPendingEmail(undefined);
      setPendingVerification(undefined);
      applyUser(undefined);
    },
    [applyUser, pendingEmail, pendingVerification],
  );

  const startGuestSession = useCallback(
    async (displayName: string) => {
      const name = displayName.trim();
      if (!name) {
        throw new Error("Enter your display name");
      }

      if (user) {
        return user;
      }

      if (supabase) {
        const result = await supabase.auth.signInAnonymously({
          options: { data: { display_name: name } },
        });
        if (result.error || !result.data.user) {
          throw result.error ?? new Error("Unable to start guest session");
        }
        const nextUser = await mapSession(result.data.session);
        if (!nextUser) {
          throw new Error("Unable to start guest session");
        }
        applyUser(nextUser);
        return nextUser;
      }

      const nextUser: AppUser = {
        id: randomId("guest"),
        isAnonymous: true,
        profile: {
          userId: "",
          displayName: name,
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        },
      };
      nextUser.profile!.userId = nextUser.id;
      await AsyncStorage.setItem(devUserKey, JSON.stringify(nextUser));
      applyUser(nextUser);
      return nextUser;
    },
    [applyUser, user],
  );

  const updateProfile = useCallback(
    async (displayName: string) => {
      if (!user || user.isAnonymous) {
        throw new Error("A host account is required");
      }

      const now = new Date().toISOString();
      const profile: Profile = {
        userId: user.id,
        displayName: displayName.trim(),
        createdAt: user.profile?.createdAt ?? now,
        updatedAt: now,
      };

      if (!profile.displayName) {
        throw new Error("Enter your display name");
      }

      if (supabase) {
        const result = await supabase.from("profiles").upsert({
          user_id: user.id,
          display_name: profile.displayName,
          updated_at: now,
        });
        if (result.error) {
          throw result.error;
        }
      }

      const nextUser = { ...user, profile };
      if (!supabase) {
        await AsyncStorage.setItem(devUserKey, JSON.stringify(nextUser));
      }
      applyUser(nextUser);
      return profile;
    },
    [applyUser, user],
  );

  const signOut = useCallback(async () => {
    if (supabase) {
      await supabase.auth.signOut();
    }
    await AsyncStorage.removeItem(devUserKey);
    applyUser(undefined);
  }, [applyUser]);

  const value = useMemo<AuthContextValue>(
    () => ({
      pendingEmail,
      pendingVerification,
      resendAvailableAt,
      confirmPasswordReset,
      requestPasswordReset,
      resendVerification,
      sendOtp,
      signInWithPassword,
      signOut,
      signUpWithPassword,
      startGuestSession,
      status,
      updateProfile,
      user,
      verifyOtp,
    }),
    [
      pendingEmail,
      pendingVerification,
      resendAvailableAt,
      confirmPasswordReset,
      requestPasswordReset,
      resendVerification,
      sendOtp,
      signInWithPassword,
      signOut,
      signUpWithPassword,
      startGuestSession,
      status,
      updateProfile,
      user,
      verifyOtp,
    ],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error("useAuth must be used inside AuthProvider");
  }
  return context;
}
