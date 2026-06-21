import { useEffect, useMemo, useState } from "react";
import { useLocalSearchParams, usePathname, useRouter } from "expo-router";
import { Check, Edit3, Lock, QrCode } from "lucide-react-native";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { ScreenHeader } from "@/components/AppChrome";
import { Button, colors, Panel, Pill, SectionTitle } from "@/components/KkbUi";
import { PhoneViewport } from "@/components/PhoneViewport";
import { useTabRealtime } from "@/hooks/useTabRealtime";
import { formatPeso } from "@/lib/money";
import { calculateSplit } from "@/lib/splitMath";
import { useAuth } from "@/state/AuthProvider";
import { useKkbStore } from "@/state/KkbStore";

export default function LiveTabScreen() {
  const router = useRouter();
  const pathname = usePathname();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { user } = useAuth();
  const { activeParticipantIds, finalizeTab, getTab, refreshTab, toggleClaim } = useKkbStore();
  const tab = getTab(id);
  const [error, setError] = useState<string>();

  useTabRealtime(id);

  useEffect(() => {
    if (!tab) {
      refreshTab(id).catch(() => undefined);
      return;
    }
    if (pathname === `/tab/${id}` && (tab.tab.status === "locked" || tab.tab.status === "settled")) {
      router.replace({ pathname: "/tab/[id]/settle", params: { id } });
    }
  }, [id, pathname, refreshTab, router, tab]);

  const activeParticipantId = tab
    ? activeParticipantIds[id] ?? tab.participants.find((participant) => participant.userId === user?.id)?.id
    : undefined;
  const isHost = tab?.tab.createdByUserId === user?.id;
  const summary = useMemo(
    () => tab ? calculateSplit(tab.tab, tab.participants, tab.items, tab.claims, tab.paymentRequests) : undefined,
    [tab],
  );
  const activeSplit = summary?.participants.find((participant) => participant.participantId === activeParticipantId);
  const claimedItemCount = tab?.items.filter((item) => tab.claims.some((claim) => claim.itemId === item.id)).length ?? 0;

  if (!tab || !summary) {
    return null;
  }

  async function lockClaims() {
    try {
      setError(undefined);
      await finalizeTab(id);
      router.replace({ pathname: "/tab/[id]/settle", params: { id } });
    } catch (lockError) {
      setError(lockError instanceof Error ? lockError.message : "Unable to lock claims");
    }
  }

  return (
    <PhoneViewport contentContainerStyle={styles.container}>
      <ScreenHeader
        onBack={() => router.replace(isHost ? "/dashboard" : "/")}
        onHome={() => router.replace(isHost ? "/dashboard" : "/")}
        title={tab.tab.merchantName}
        subtitle={`${tab.tab.inviteCode} · claiming is open`}
      />
      <View style={styles.statusRow}>
        <Pill label={isHost ? "Host view" : "Guest view"} tone={isHost ? "green" : "blue"} />
        <Text style={styles.progress}>{claimedItemCount}/{tab.items.length} items claimed</Text>
      </View>
      {isHost ? (
        <Panel>
          <SectionTitle kicker="Host controls" title="Watch the table fill up" />
          <Text style={styles.copy}>You can claim your own items too. Locking is available after every priced item has a claimant.</Text>
          <View style={styles.actionRow}>
            <Button
              icon={Edit3}
              label="Edit receipt"
              onPress={() => router.push({ pathname: "/create/[id]/review", params: { id } })}
              tone="secondary"
            />
            <Button
              icon={QrCode}
              label="Invite"
              onPress={() => router.push({ pathname: "/create/[id]/invite", params: { id } })}
              tone="secondary"
            />
          </View>
        </Panel>
      ) : (
        <Panel>
          <SectionTitle kicker="Your running total" title={formatPeso(activeSplit?.totalCents ?? 0)} />
          <Text style={styles.copy}>Tap an available item to claim it. Once claimed, it is reserved for that person.</Text>
        </Panel>
      )}
      <Panel>
        <SectionTitle kicker="Receipt" title={isHost ? "Claims by item" : "What did you eat?"} />
        <View style={styles.itemList}>
          {tab.items.map((item) => {
            const claim = tab.claims.find((candidate) => candidate.itemId === item.id);
            const claimant = tab.participants.find((participant) => participant.id === claim?.participantId);
            const active = claim?.participantId === activeParticipantId;
            const unavailable = Boolean(claim && !active);
            return (
              <Pressable
                accessibilityRole="button"
                disabled={unavailable}
                key={item.id}
                onPress={() => toggleClaim(id, item.id).catch((claimError) => {
                  setError(claimError instanceof Error ? claimError.message : "Unable to claim item");
                })}
                style={[styles.itemRow, active && styles.itemRowActive, unavailable && styles.itemRowUnavailable]}
              >
                <View style={[styles.check, active && styles.checkActive]}>
                  <Check color={active ? "#ffffff" : colors.green} size={17} />
                </View>
                <View style={styles.itemInfo}>
                  <Text style={styles.itemName}>{item.name}</Text>
                  <Text style={styles.claimants}>
                    {claimant ? (active ? "Claimed by you" : `Claimed by ${claimant.displayName}`) : "Available"}
                  </Text>
                </View>
                <Text style={styles.itemAmount}>{formatPeso(item.totalPriceCents)}</Text>
              </Pressable>
            );
          })}
        </View>
      </Panel>
      {!isHost && error ? <Text style={styles.error}>{error}</Text> : null}
      {isHost ? (
        <Panel>
          <SectionTitle kicker="Finalize" title={formatPeso(summary.assignedTotalCents)} />
          <Text style={styles.copy}>
            {summary.unclaimedSubtotalCents > 0
              ? `${formatPeso(summary.unclaimedSubtotalCents)} is still unclaimed.`
              : "All items are claimed. Lock the bill to freeze payment amounts."}
          </Text>
          <Button
            disabled={summary.unclaimedSubtotalCents > 0}
            icon={Lock}
            label="Lock claims and calculate"
            onPress={lockClaims}
          />
          {error ? <Text style={styles.error}>{error}</Text> : null}
        </Panel>
      ) : null}
    </PhoneViewport>
  );
}

const styles = StyleSheet.create({
  actionRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
  },
  check: {
    alignItems: "center",
    borderColor: colors.green,
    borderRadius: 8,
    borderWidth: 1,
    height: 38,
    justifyContent: "center",
    width: 38,
  },
  checkActive: {
    backgroundColor: colors.green,
  },
  claimants: {
    color: colors.muted,
    fontSize: 12,
    fontWeight: "700",
  },
  container: {
    gap: 15,
    padding: 20,
    paddingBottom: 34,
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
  itemAmount: {
    color: colors.ink,
    fontSize: 14,
    fontWeight: "900",
  },
  itemInfo: {
    flex: 1,
  },
  itemList: {
    gap: 9,
  },
  itemName: {
    color: colors.ink,
    fontSize: 15,
    fontWeight: "900",
  },
  itemRow: {
    alignItems: "center",
    backgroundColor: "#fffef9",
    borderColor: colors.border,
    borderRadius: 8,
    borderWidth: 1,
    flexDirection: "row",
    gap: 10,
    padding: 10,
  },
  itemRowActive: {
    backgroundColor: "#e9f7f3",
    borderColor: "#74b8ae",
  },
  itemRowUnavailable: {
    backgroundColor: "#eeeae2",
    opacity: 0.58,
  },
  progress: {
    color: colors.muted,
    fontSize: 13,
    fontWeight: "800",
  },
  statusRow: {
    alignItems: "center",
    flexDirection: "row",
    justifyContent: "space-between",
  },
});
