import { useMemo, useState } from "react";
import { Link, useRouter } from "expo-router";
import { LogOut, Plus, Settings, UsersRound } from "lucide-react-native";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { BrandHeader } from "@/components/AppChrome";
import { Button, colors, Panel, Pill, SectionTitle } from "@/components/KkbUi";
import { PhoneViewport } from "@/components/PhoneViewport";
import { useHostGate } from "@/hooks/useHostGate";
import { useAuth } from "@/state/AuthProvider";
import { useKkbStore } from "@/state/KkbStore";
import { KkbTab } from "@/types/domain";

export default function DashboardScreen() {
  const router = useRouter();
  const ready = useHostGate();
  const { signOut, user } = useAuth();
  const { createDraftTab, tabs } = useKkbStore();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const ownedTabs = useMemo(
    () => tabs.filter((tab) => tab.tab.createdByUserId === user?.id),
    [tabs, user?.id],
  );
  const activeTabs = ownedTabs.filter((tab) => tab.tab.status !== "settled");
  const settledTabs = ownedTabs.filter((tab) => tab.tab.status === "settled");

  if (!ready) {
    return null;
  }

  async function create() {
    try {
      setBusy(true);
      setError(undefined);
      const tabId = await createDraftTab();
      router.replace({ pathname: "/create/[id]/scan", params: { id: tabId } });
    } catch (createError) {
      setError(createError instanceof Error ? createError.message : "Unable to create tab");
    } finally {
      setBusy(false);
    }
  }

  async function logout() {
    await signOut();
    router.replace("/");
  }

  function activeTabHref(tab: KkbTab) {
    if (tab.tab.status === "draft") {
      return tab.items.length
        ? { pathname: "/create/[id]/review" as const, params: { id: tab.tab.id } }
        : { pathname: "/create/[id]/scan" as const, params: { id: tab.tab.id } };
    }
    return tab.tab.status === "open"
      ? { pathname: "/tab/[id]" as const, params: { id: tab.tab.id } }
      : { pathname: "/tab/[id]/settle" as const, params: { id: tab.tab.id } };
  }

  return (
    <PhoneViewport contentContainerStyle={styles.container}>
      <BrandHeader badge="Host" />
      <View style={styles.welcome}>
        <Text style={styles.hello}>Hi, {user?.profile?.displayName}</Text>
        <Text style={styles.copy}>Start a new split or return to an active table.</Text>
      </View>
      <View style={styles.primaryActions}>
        <Button disabled={busy} icon={Plus} label="Create tab" onPress={create} />
        <Button icon={UsersRound} label="Join tab" onPress={() => router.push("/join")} tone="secondary" />
        <Button icon={Settings} label="Wallet settings" onPress={() => router.push("/settings")} tone="secondary" />
      </View>
      {error ? <Text style={styles.error}>{error}</Text> : null}
      <Panel>
        <SectionTitle kicker="In progress" title="Active tabs" />
        {activeTabs.length ? (
          <ScrollView
            contentContainerStyle={styles.tabList}
            nestedScrollEnabled
            showsVerticalScrollIndicator={activeTabs.length > 2}
            style={styles.tabScroller}
          >
            {activeTabs.map((tab) => (
              <Link asChild href={activeTabHref(tab)} key={tab.tab.id}>
                <Pressable style={styles.tabRow}>
                  <View style={styles.tabInfo}>
                    <Text style={styles.tabName}>{tab.tab.merchantName}</Text>
                    <Text style={styles.tabMeta}>{tab.participants.length} people · {tab.items.length} items</Text>
                  </View>
                  <Pill label={tab.tab.status} tone={tab.tab.status === "locked" ? "yellow" : "green"} />
                </Pressable>
              </Link>
            ))}
          </ScrollView>
        ) : <Text style={styles.empty}>No active tabs yet.</Text>}
      </Panel>
      <Panel>
        <SectionTitle kicker="History" title="Settled tabs" />
        {settledTabs.length ? (
          <ScrollView
            contentContainerStyle={styles.tabList}
            nestedScrollEnabled
            showsVerticalScrollIndicator={settledTabs.length > 2}
            style={styles.tabScroller}
          >
            {settledTabs.map((tab) => (
              <Link asChild href={{ pathname: "/tab/[id]/settle", params: { id: tab.tab.id } }} key={tab.tab.id}>
                <Pressable style={styles.tabRow}>
                  <View style={styles.tabInfo}>
                    <Text style={styles.tabName}>{tab.tab.merchantName}</Text>
                    <Text style={styles.tabMeta}>{tab.tab.inviteCode}</Text>
                  </View>
                  <Pill label="settled" tone="blue" />
                </Pressable>
              </Link>
            ))}
          </ScrollView>
        ) : <Text style={styles.empty}>Settled bills will appear here.</Text>}
      </Panel>
      <Button icon={LogOut} label="Sign out" onPress={logout} tone="quiet" />
    </PhoneViewport>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: 16,
    padding: 20,
    paddingBottom: 32,
  },
  copy: {
    color: colors.muted,
    fontSize: 14,
  },
  empty: {
    color: colors.muted,
    fontSize: 14,
  },
  error: {
    color: colors.coral,
    fontWeight: "700",
  },
  hello: {
    color: colors.ink,
    fontSize: 27,
    fontWeight: "900",
  },
  primaryActions: {
    gap: 10,
  },
  tabInfo: {
    flex: 1,
  },
  tabList: {
    gap: 10,
    paddingRight: 4,
  },
  tabMeta: {
    color: colors.muted,
    fontSize: 12,
    fontWeight: "700",
  },
  tabName: {
    color: colors.ink,
    fontSize: 16,
    fontWeight: "900",
  },
  tabRow: {
    alignItems: "center",
    backgroundColor: "#fffef9",
    borderColor: colors.border,
    borderRadius: 8,
    borderWidth: 1,
    flexDirection: "row",
    gap: 10,
    padding: 12,
  },
  tabScroller: {
    maxHeight: 220,
  },
  welcome: {
    gap: 5,
    paddingVertical: 8,
  },
});
