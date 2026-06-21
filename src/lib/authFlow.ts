import { AppUser, AuthStatus } from "@/types/domain";

export const DEV_OTP = "123456";

export function resolveLaunchRoute(status: AuthStatus, user?: AppUser) {
  if (status === "loading") {
    return undefined;
  }
  if (status === "authenticated") {
    return user?.profile ? "/dashboard" : "/onboarding";
  }
  return "/";
}

export function validateDevOtp(code: string) {
  return code === DEV_OTP;
}
