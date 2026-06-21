import { useEffect } from "react";
import { usePathname, useRouter } from "expo-router";
import { useAuth } from "@/state/AuthProvider";

export function useHostGate() {
  const router = useRouter();
  const pathname = usePathname();
  const auth = useAuth();

  useEffect(() => {
    const isVisibleHostRoute = pathname === "/dashboard" || pathname.startsWith("/create/");
    if (!isVisibleHostRoute || auth.status === "loading") {
      return;
    }
    if (auth.status !== "authenticated") {
      router.replace("/");
      return;
    }
    if (!auth.user?.profile) {
      router.replace("/onboarding");
    }
  }, [auth.status, auth.user?.profile, pathname, router]);

  return auth.status === "authenticated" && Boolean(auth.user?.profile);
}
