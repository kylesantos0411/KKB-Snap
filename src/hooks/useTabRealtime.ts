import { useEffect } from "react";
import { subscribeToTabChanges } from "@/lib/realtime";
import { useKkbStore } from "@/state/KkbStore";

export function useTabRealtime(tabId: string | undefined) {
  const { isRemoteConfigured, refreshTab } = useKkbStore();

  useEffect(() => {
    if (!tabId || !isRemoteConfigured) {
      return undefined;
    }

    refreshTab(tabId).catch(() => undefined);
    return subscribeToTabChanges(tabId, () => {
      refreshTab(tabId).catch(() => undefined);
    });
  }, [isRemoteConfigured, refreshTab, tabId]);
}
