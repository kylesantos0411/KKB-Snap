import AsyncStorage from "@react-native-async-storage/async-storage";
import { createContext, PropsWithChildren, useCallback, useContext, useEffect, useMemo, useState } from "react";
import {
  ItemClaim,
  KkbTab,
  Participant,
  PaymentProfile,
  PaymentRequest,
  ReceiptDraft,
  ReceiptItem,
  TabPreview,
  TabRecord,
} from "@/types/domain";
import { randomId } from "@/lib/ids";
import { calculateSplit } from "@/lib/splitMath";
import { canReopenTab, finalizationError, statusAfterPaymentConfirmation } from "@/lib/tabLifecycle";
import { createDemoTab, demoPaymentProfile } from "@/lib/sampleData";
import { isSupabaseConfigured, supabase } from "@/lib/supabase";
import { useAuth } from "./AuthProvider";

const avatarColors = ["#0f766e", "#b45309", "#2563eb", "#be123c", "#4d7c0f", "#7c3aed"];
const devTabsKey = "kkb-snap-dev-tabs";

interface KkbStoreValue {
  activeParticipantIds: Record<string, string>;
  confirmPayment: (tabId: string, participantId: string) => Promise<void>;
  createDraftTab: () => Promise<string>;
  currentPaymentProfile?: PaymentProfile;
  finalizeTab: (tabId: string) => Promise<void>;
  getPreview: (inviteCode: string) => Promise<TabPreview | undefined>;
  getTab: (tabId: string) => KkbTab | undefined;
  importReceiptDraft: (tabId: string, draft: ReceiptDraft) => Promise<void>;
  isRemoteConfigured: boolean;
  joinTab: (inviteCode: string, displayName: string) => Promise<string>;
  markPaymentSent: (tabId: string, participantId: string) => Promise<void>;
  publishTab: (tabId: string) => Promise<void>;
  refreshTab: (tabId: string) => Promise<void>;
  removeItem: (tabId: string, itemId: string) => Promise<void>;
  reopenTab: (tabId: string) => Promise<void>;
  savePaymentProfile: (profile: PaymentProfile) => Promise<void>;
  tabs: KkbTab[];
  toggleClaim: (tabId: string, itemId: string) => Promise<void>;
  updateItem: (tabId: string, itemId: string, patch: Partial<ReceiptItem>) => Promise<void>;
  updateTabCharges: (
    tabId: string,
    patch: Pick<TabRecord, "merchantName" | "taxCents" | "serviceChargeCents" | "tipCents">,
  ) => Promise<void>;
  uploadPaymentQr: (uri: string, provider: PaymentProfile["provider"], accountHint?: string) => Promise<PaymentProfile>;
}

const KkbStoreContext = createContext<KkbStoreValue | undefined>(undefined);

function colorFor(value: string) {
  return avatarColors[Math.abs([...value].reduce((sum, char) => sum + char.charCodeAt(0), 0)) % avatarColors.length];
}

function replaceTab(tabs: KkbTab[], nextTab: KkbTab) {
  return tabs.some((tab) => tab.tab.id === nextTab.tab.id)
    ? tabs.map((tab) => (tab.tab.id === nextTab.tab.id ? nextTab : tab))
    : [nextTab, ...tabs];
}

function isUuid(value: string) {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);
}

function mapParticipant(row: Record<string, any>): Participant {
  return {
    id: row.id,
    tabId: row.tab_id,
    userId: row.user_id,
    displayName: row.display_name,
    role: row.role,
    avatarColor: row.avatar_color,
    joinedAt: row.joined_at,
  };
}

function mapItem(row: Record<string, any>): ReceiptItem {
  return {
    id: row.id,
    tabId: row.tab_id,
    name: row.name,
    quantity: Number(row.quantity),
    unitPriceCents: row.unit_price_cents,
    totalPriceCents: row.total_price_cents,
    sortOrder: row.sort_order,
    confidence: row.confidence ?? undefined,
    source: row.source,
  };
}

function mapClaim(row: Record<string, any>): ItemClaim {
  return {
    id: row.id,
    tabId: row.tab_id,
    itemId: row.item_id,
    participantId: row.participant_id,
    createdAt: row.created_at,
  };
}

function mapPaymentRequest(row: Record<string, any>): PaymentRequest {
  return {
    id: row.id,
    tabId: row.tab_id,
    participantId: row.participant_id,
    amountCents: row.amount_cents,
    status: row.status,
    sentAt: row.sent_at ?? undefined,
    paidAt: row.paid_at ?? undefined,
  };
}

async function mapPaymentProfile(row: Record<string, any> | null): Promise<PaymentProfile | undefined> {
  if (!row) {
    return undefined;
  }

  let qrImageUrl = row.qr_image_url ?? undefined;
  if (supabase && qrImageUrl && !qrImageUrl.startsWith("http") && !qrImageUrl.startsWith("data:")) {
    const signed = await supabase.storage.from("wallet-qrs").createSignedUrl(qrImageUrl, 3600);
    qrImageUrl = signed.data?.signedUrl ?? undefined;
  }

  return {
    id: row.id,
    userId: row.user_id,
    provider: row.provider,
    displayName: row.display_name,
    accountHint: row.account_hint ?? undefined,
    paymentUri: row.payment_uri ?? undefined,
    qrImageUrl,
    isDefault: row.is_default,
  };
}

export function KkbStoreProvider({ children }: PropsWithChildren) {
  const { startGuestSession, status, user } = useAuth();
  const [tabs, setTabs] = useState<KkbTab[]>(() => [createDemoTab("Ari", demoPaymentProfile)]);
  const [activeParticipantIds, setActiveParticipantIds] = useState<Record<string, string>>({});
  const [currentPaymentProfile, setCurrentPaymentProfile] = useState<PaymentProfile>();
  const [localTabsLoaded, setLocalTabsLoaded] = useState(Boolean(supabase));

  useEffect(() => {
    if (supabase) {
      return;
    }
    AsyncStorage.getItem(devTabsKey)
      .then((stored) => {
        if (stored) {
          setTabs(JSON.parse(stored) as KkbTab[]);
        }
      })
      .finally(() => setLocalTabsLoaded(true));
  }, []);

  useEffect(() => {
    if (!supabase && localTabsLoaded) {
      AsyncStorage.setItem(devTabsKey, JSON.stringify(tabs)).catch(() => undefined);
    }
  }, [localTabsLoaded, tabs]);

  const getTab = useCallback((tabId: string) => tabs.find((tab) => tab.tab.id === tabId), [tabs]);

  useEffect(() => {
    async function fetchDefaultPaymentProfile() {
      if (!supabase || !user?.id) {
        setCurrentPaymentProfile(undefined);
        return;
      }

      const result = await supabase
        .from("payment_profiles")
        .select("*")
        .eq("user_id", user.id)
        .eq("is_default", true)
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle();
      setCurrentPaymentProfile(await mapPaymentProfile(result.data));
    }

    fetchDefaultPaymentProfile().catch(() => setCurrentPaymentProfile(undefined));
  }, [user?.id]);

  const fetchRemoteTab = useCallback(async (tabId: string) => {
    if (!supabase) {
      return undefined;
    }

    const [tabResult, participantsResult, itemsResult, claimsResult, requestsResult] = await Promise.all([
      supabase.from("tabs").select("*").eq("id", tabId).maybeSingle(),
      supabase.from("participants").select("*").eq("tab_id", tabId).order("joined_at"),
      supabase.from("receipt_items").select("*").eq("tab_id", tabId).order("sort_order"),
      supabase.from("item_claims").select("*").eq("tab_id", tabId),
      supabase.from("payment_requests").select("*").eq("tab_id", tabId),
    ]);

    if (!tabResult.data) {
      return undefined;
    }

    const participants = (participantsResult.data ?? []).map(mapParticipant);
    const profileResult = await supabase
      .from("payment_profiles")
      .select("*")
      .eq("user_id", tabResult.data.created_by_user_id)
      .eq("is_default", true)
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();
    const host = participants.find((participant) => participant.role === "host") ?? participants[0];
    const remoteTab: KkbTab = {
      tab: {
        id: tabResult.data.id,
        inviteCode: tabResult.data.invite_code,
        createdByUserId: tabResult.data.created_by_user_id,
        merchantName: tabResult.data.merchant_name,
        receiptDate: tabResult.data.receipt_date ?? undefined,
        taxCents: tabResult.data.tax_cents,
        serviceChargeCents: tabResult.data.service_charge_cents,
        tipCents: tabResult.data.tip_cents,
        status: tabResult.data.status,
        hostParticipantId: host?.id ?? "",
        createdAt: tabResult.data.created_at,
        updatedAt: tabResult.data.updated_at,
      },
      participants,
      items: (itemsResult.data ?? []).map(mapItem),
      claims: (claimsResult.data ?? []).map(mapClaim),
      paymentRequests: (requestsResult.data ?? []).map(mapPaymentRequest),
      hostPaymentProfile: await mapPaymentProfile(profileResult.data),
    };
    const activeParticipant = participants.find((participant) => participant.userId === user?.id);

    setTabs((currentTabs) => replaceTab(currentTabs, remoteTab));
    if (activeParticipant) {
      setActiveParticipantIds((current) => ({ ...current, [tabId]: activeParticipant.id }));
    }
    return remoteTab;
  }, [user?.id]);

  const refreshTab = useCallback(async (tabId: string) => {
    await fetchRemoteTab(tabId);
  }, [fetchRemoteTab]);

  useEffect(() => {
    if (!supabase || status !== "authenticated" || !user) {
      return;
    }

    supabase
      .from("participants")
      .select("tab_id")
      .eq("user_id", user.id)
      .then(({ data }) => Promise.all((data ?? []).map((row) => fetchRemoteTab(row.tab_id))));
  }, [fetchRemoteTab, status, user]);

  const remoteTabIdsKey = useMemo(
    () => [...new Set(tabs.map((tab) => tab.tab.id).filter(isUuid))].sort().join(","),
    [tabs],
  );

  useEffect(() => {
    if (!supabase || !remoteTabIdsKey || status === "signedOut" || status === "loading") {
      return;
    }

    const client = supabase;
    const remoteTabIds = remoteTabIdsKey.split(",");
    const channels = remoteTabIds.map((tabId) =>
      client
        .channel(`kkb-tab-${tabId}`)
        .on("postgres_changes", {
          event: "*",
          schema: "public",
          table: "tabs",
          filter: `id=eq.${tabId}`,
        }, () => void fetchRemoteTab(tabId))
        .on("postgres_changes", {
          event: "*",
          schema: "public",
          table: "participants",
          filter: `tab_id=eq.${tabId}`,
        }, () => void fetchRemoteTab(tabId))
        .on("postgres_changes", {
          event: "*",
          schema: "public",
          table: "receipt_items",
          filter: `tab_id=eq.${tabId}`,
        }, () => void fetchRemoteTab(tabId))
        .on("postgres_changes", {
          event: "*",
          schema: "public",
          table: "item_claims",
          filter: `tab_id=eq.${tabId}`,
        }, () => void fetchRemoteTab(tabId))
        .on("postgres_changes", {
          event: "*",
          schema: "public",
          table: "payment_requests",
          filter: `tab_id=eq.${tabId}`,
        }, () => void fetchRemoteTab(tabId))
        .subscribe(),
    );

    return () => {
      channels.forEach((channel) => {
        void client.removeChannel(channel);
      });
    };
  }, [fetchRemoteTab, remoteTabIdsKey, status]);

  const createDraftTab = useCallback(async () => {
    if (status !== "authenticated" || !user?.profile) {
      throw new Error("Complete host login and profile setup first");
    }

    if (supabase) {
      const tabResult = await supabase
        .from("tabs")
        .insert({ merchant_name: "Untitled tab", status: "draft", created_by_user_id: user.id })
        .select("*")
        .single();
      if (tabResult.error) {
        throw tabResult.error;
      }

      const participantResult = await supabase
        .from("participants")
        .insert({
          tab_id: tabResult.data.id,
          user_id: user.id,
          display_name: user.profile.displayName,
          role: "host",
          avatar_color: colorFor(user.profile.displayName),
        })
        .select("*")
        .single();
      if (participantResult.error) {
        throw participantResult.error;
      }
      await fetchRemoteTab(tabResult.data.id);
      return tabResult.data.id as string;
    }

    const tabId = randomId("tab");
    const hostId = randomId("participant");
    const now = new Date().toISOString();
    const draft: KkbTab = {
      tab: {
        id: tabId,
        inviteCode: Math.random().toString(36).slice(2, 8).toUpperCase(),
        createdByUserId: user.id,
        merchantName: "Untitled tab",
        taxCents: 0,
        serviceChargeCents: 0,
        tipCents: 0,
        status: "draft",
        hostParticipantId: hostId,
        createdAt: now,
      },
      participants: [{
        id: hostId,
        tabId,
        userId: user.id,
        displayName: user.profile.displayName,
        role: "host",
        avatarColor: colorFor(user.profile.displayName),
        joinedAt: now,
      }],
      items: [],
      claims: [],
      paymentRequests: [],
    };
    setTabs((currentTabs) => [draft, ...currentTabs]);
    setActiveParticipantIds((current) => ({ ...current, [tabId]: hostId }));
    return tabId;
  }, [fetchRemoteTab, status, user]);

  const getPreview = useCallback(async (inviteCode: string) => {
    const normalized = inviteCode.trim().toUpperCase();
    if (!normalized) {
      return undefined;
    }

    if (supabase) {
      const result = await supabase.rpc("preview_tab_by_code", { target_invite_code: normalized });
      if (result.error || !result.data?.[0]) {
        return undefined;
      }
      const row = result.data[0];
      return {
        tabId: row.tab_id,
        inviteCode: row.invite_code,
        merchantName: row.merchant_name,
        hostName: row.host_name,
        participantCount: Number(row.participant_count),
        status: row.status,
      } satisfies TabPreview;
    }

    const found = tabs.find((tab) => tab.tab.inviteCode === normalized || tab.tab.id === inviteCode);
    if (!found || found.tab.status === "draft") {
      return undefined;
    }
    return {
      tabId: found.tab.id,
      inviteCode: found.tab.inviteCode,
      merchantName: found.tab.merchantName,
      hostName: found.participants.find((participant) => participant.role === "host")?.displayName ?? "Host",
      participantCount: found.participants.length,
      status: found.tab.status,
    };
  }, [tabs]);

  const joinTab = useCallback(async (inviteCode: string, displayName: string) => {
    const guest = user ?? await startGuestSession(displayName);
    if (supabase) {
      const result = await supabase.rpc("join_tab_by_code", {
        target_invite_code: inviteCode.trim(),
        participant_name: displayName.trim(),
      });
      if (result.error) {
        throw result.error;
      }
      await fetchRemoteTab(result.data as string);
      return result.data as string;
    }

    const preview = await getPreview(inviteCode);
    if (!preview) {
      throw new Error("Tab not found");
    }
    const target = tabs.find((tab) => tab.tab.id === preview.tabId)!;
    const existing = target.participants.find((participant) => participant.userId === guest.id);
    const participant = existing ?? {
      id: randomId("participant"),
      tabId: target.tab.id,
      userId: guest.id,
      displayName: displayName.trim(),
      role: "guest" as const,
      avatarColor: colorFor(displayName),
      joinedAt: new Date().toISOString(),
    };
    setTabs((currentTabs) => currentTabs.map((tab) =>
      tab.tab.id === target.tab.id && !existing ? { ...tab, participants: [...tab.participants, participant] } : tab,
    ));
    setActiveParticipantIds((current) => ({ ...current, [target.tab.id]: participant.id }));
    return target.tab.id;
  }, [fetchRemoteTab, getPreview, startGuestSession, tabs, user]);

  const updateTabCharges = useCallback<KkbStoreValue["updateTabCharges"]>(async (tabId, patch) => {
    setTabs((currentTabs) => currentTabs.map((tab) =>
      tab.tab.id === tabId ? { ...tab, tab: { ...tab.tab, ...patch, updatedAt: new Date().toISOString() } } : tab,
    ));
    if (supabase) {
      const result = await supabase.from("tabs").update({
        merchant_name: patch.merchantName,
        tax_cents: patch.taxCents,
        service_charge_cents: patch.serviceChargeCents,
        tip_cents: patch.tipCents,
      }).eq("id", tabId);
      if (result.error) {
        throw result.error;
      }
    }
  }, []);

  const importReceiptDraft = useCallback<KkbStoreValue["importReceiptDraft"]>(async (tabId, draft) => {
    const nextItems = draft.items.filter((item) => item.totalPriceCents > 0).map((item, index) => ({
      id: randomId("item"),
      tabId,
      name: item.name,
      quantity: item.quantity,
      unitPriceCents: item.unitPriceCents,
      totalPriceCents: item.totalPriceCents,
      sortOrder: index,
      confidence: item.confidence,
      source: "ocr" as const,
    }));
    setTabs((currentTabs) => currentTabs.map((tab) => tab.tab.id === tabId ? {
      ...tab,
      tab: {
        ...tab.tab,
        merchantName: draft.merchantName || tab.tab.merchantName,
        receiptDate: draft.receiptDate,
        taxCents: draft.taxCents ?? tab.tab.taxCents,
      },
      items: nextItems,
      claims: [],
    } : tab));
    if (supabase) {
      await supabase.from("receipt_items").delete().eq("tab_id", tabId);
      await supabase.from("tabs").update({
        merchant_name: draft.merchantName,
        receipt_date: draft.receiptDate,
        tax_cents: draft.taxCents ?? 0,
      }).eq("id", tabId);
      if (nextItems.length) {
        await supabase.from("receipt_items").insert(nextItems.map((item) => ({
          tab_id: tabId,
          name: item.name,
          quantity: item.quantity,
          unit_price_cents: item.unitPriceCents,
          total_price_cents: item.totalPriceCents,
          sort_order: item.sortOrder,
          confidence: item.confidence,
          source: item.source,
        })));
      }
      await fetchRemoteTab(tabId);
    }
  }, [fetchRemoteTab]);

  const updateItem = useCallback<KkbStoreValue["updateItem"]>(async (tabId, itemId, patch) => {
    let createdItem: ReceiptItem | undefined;
    setTabs((currentTabs) => currentTabs.map((tab) => {
      if (tab.tab.id !== tabId) {
        return tab;
      }
      if (itemId === "new") {
        createdItem = {
          id: randomId("item"),
          tabId,
          name: patch.name || "New item",
          quantity: patch.quantity ?? 1,
          unitPriceCents: patch.unitPriceCents ?? patch.totalPriceCents ?? 0,
          totalPriceCents: patch.totalPriceCents ?? patch.unitPriceCents ?? 0,
          sortOrder: tab.items.length,
          source: "manual",
        };
        return { ...tab, items: [...tab.items, createdItem] };
      }
      return { ...tab, items: tab.items.map((item) => item.id === itemId ? { ...item, ...patch } : item) };
    }));
    if (supabase) {
      if (itemId === "new") {
        await supabase.from("receipt_items").insert({
          tab_id: tabId,
          name: patch.name || "New item",
          quantity: patch.quantity ?? 1,
          unit_price_cents: patch.unitPriceCents ?? patch.totalPriceCents ?? 0,
          total_price_cents: patch.totalPriceCents ?? patch.unitPriceCents ?? 0,
          source: "manual",
        });
      } else {
        await supabase.from("receipt_items").update({
          name: patch.name,
          quantity: patch.quantity,
          unit_price_cents: patch.unitPriceCents,
          total_price_cents: patch.totalPriceCents,
        }).eq("id", itemId);
      }
    }
  }, []);

  const removeItem = useCallback(async (tabId: string, itemId: string) => {
    setTabs((currentTabs) => currentTabs.map((tab) => tab.tab.id === tabId ? {
      ...tab,
      items: tab.items.filter((item) => item.id !== itemId),
      claims: tab.claims.filter((claim) => claim.itemId !== itemId),
    } : tab));
    if (supabase) {
      await supabase.from("receipt_items").delete().eq("id", itemId);
    }
  }, []);

  const publishTab = useCallback(async (tabId: string) => {
    const tab = getTab(tabId);
    if (!tab || !tab.items.length) {
      throw new Error("Add at least one receipt item");
    }
    setTabs((currentTabs) => currentTabs.map((current) =>
      current.tab.id === tabId ? { ...current, tab: { ...current.tab, status: "open" } } : current,
    ));
    if (supabase) {
      const result = await supabase.from("tabs").update({ status: "open" }).eq("id", tabId);
      if (result.error) {
        throw result.error;
      }
    }
  }, [getTab]);

  const toggleClaim = useCallback(async (tabId: string, itemId: string) => {
    const tab = getTab(tabId);
    if (!tab || tab.tab.status !== "open") {
      return;
    }
    const participantId = activeParticipantIds[tabId] ??
      tab.participants.find((participant) => participant.userId === user?.id)?.id;
    if (!participantId) {
      throw new Error("Join this tab before claiming items");
    }
    const existing = tab.claims.find((claim) => claim.itemId === itemId);
    if (existing && existing.participantId !== participantId) {
      const claimant = tab.participants.find((participant) => participant.id === existing.participantId);
      throw new Error(`${claimant?.displayName ?? "Another person"} already claimed this item`);
    }
    if (supabase) {
      if (existing) {
        await supabase.from("item_claims").delete().eq("id", existing.id);
      } else {
        const result = await supabase
          .from("item_claims")
          .insert({ tab_id: tabId, item_id: itemId, participant_id: participantId });
        if (result.error) {
          if (result.error.code === "23505") {
            await fetchRemoteTab(tabId);
            throw new Error("Another person just claimed this item");
          }
          throw result.error;
        }
      }
      await fetchRemoteTab(tabId);
      return;
    }
    setTabs((currentTabs) => currentTabs.map((current) => current.tab.id === tabId ? {
      ...current,
      claims: existing
        ? current.claims.filter((claim) => claim.id !== existing.id)
        : [...current.claims, {
            id: randomId("claim"),
            tabId,
            itemId,
            participantId,
            createdAt: new Date().toISOString(),
          }],
    } : current));
  }, [activeParticipantIds, fetchRemoteTab, getTab, user?.id]);

  const finalizeTab = useCallback(async (tabId: string) => {
    const current = getTab(tabId);
    if (!current) {
      throw new Error("Tab not found");
    }
    const summary = calculateSplit(current.tab, current.participants, current.items, current.claims);
    const validationError = finalizationError(summary);
    if (validationError) {
      throw new Error(validationError);
    }
    const allocations = summary.participants.filter((participant) => participant.totalCents > 0);
    const requests: PaymentRequest[] = allocations
      .filter((participant) => participant.participantId !== current.tab.hostParticipantId)
      .map((participant) => ({
        id: randomId("payment"),
        tabId,
        participantId: participant.participantId,
        amountCents: participant.totalCents,
        status: "pending",
      }));
    if (supabase) {
      const result = await supabase.rpc("finalize_tab", {
        target_tab_id: tabId,
        payment_amounts: allocations.map((participant) => ({
          participant_id: participant.participantId,
          amount_cents: participant.totalCents,
        })),
      });
      if (result.error) {
        throw result.error;
      }
      await fetchRemoteTab(tabId);
      return;
    }
    setTabs((currentTabs) => currentTabs.map((tab) =>
      tab.tab.id === tabId
        ? {
            ...tab,
            tab: { ...tab.tab, status: requests.length ? "locked" : "settled" },
            paymentRequests: requests,
          }
        : tab,
    ));
  }, [fetchRemoteTab, getTab]);

  const reopenTab = useCallback(async (tabId: string) => {
    const tab = getTab(tabId);
    if (tab && !canReopenTab(tab.paymentRequests)) {
      throw new Error("A sent payment prevents reopening");
    }
    if (supabase) {
      const result = await supabase.rpc("reopen_tab", { target_tab_id: tabId });
      if (result.error) {
        throw result.error;
      }
      await fetchRemoteTab(tabId);
      return;
    }
    setTabs((currentTabs) => currentTabs.map((current) =>
      current.tab.id === tabId
        ? { ...current, tab: { ...current.tab, status: "open" }, paymentRequests: [] }
        : current,
    ));
  }, [fetchRemoteTab, getTab]);

  const markPaymentSent = useCallback(async (tabId: string, participantId: string) => {
    if (supabase) {
      const request = getTab(tabId)?.paymentRequests.find((payment) => payment.participantId === participantId);
      if (!request) {
        throw new Error("Payment request not found");
      }
      const result = await supabase.rpc("mark_payment_sent", { target_request_id: request.id });
      if (result.error) {
        throw result.error;
      }
      await fetchRemoteTab(tabId);
      return;
    }
    setTabs((currentTabs) => currentTabs.map((tab) => tab.tab.id === tabId ? {
      ...tab,
      paymentRequests: tab.paymentRequests.map((request) =>
        request.participantId === participantId
          ? { ...request, status: "sent", sentAt: new Date().toISOString() }
          : request,
      ),
    } : tab));
  }, [fetchRemoteTab, getTab]);

  const confirmPayment = useCallback(async (tabId: string, participantId: string) => {
    if (supabase) {
      const request = getTab(tabId)?.paymentRequests.find((payment) => payment.participantId === participantId);
      if (!request) {
        throw new Error("Payment request not found");
      }
      const result = await supabase.rpc("confirm_payment_received", { target_request_id: request.id });
      if (result.error) {
        throw result.error;
      }
      await fetchRemoteTab(tabId);
      return;
    }
    setTabs((currentTabs) => currentTabs.map((tab) => {
      if (tab.tab.id !== tabId) {
        return tab;
      }
      const requests = tab.paymentRequests.map((request) =>
        request.participantId === participantId
          ? { ...request, status: "paid" as const, paidAt: new Date().toISOString() }
          : request,
      );
      return {
        ...tab,
        tab: { ...tab.tab, status: statusAfterPaymentConfirmation(tab.tab.status, requests) },
        paymentRequests: requests,
      };
    }));
  }, [fetchRemoteTab, getTab]);

  const savePaymentProfile = useCallback(async (profile: PaymentProfile) => {
    setCurrentPaymentProfile(profile);
    setTabs((currentTabs) => currentTabs.map((tab) =>
      tab.tab.createdByUserId === user?.id ? { ...tab, hostPaymentProfile: profile } : tab,
    ));
    if (supabase && user) {
      await supabase.from("payment_profiles").update({ is_default: false }).eq("user_id", user.id);
      const result = await supabase.from("payment_profiles").insert({
        user_id: user.id,
        provider: profile.provider,
        display_name: profile.displayName,
        account_hint: profile.accountHint,
        payment_uri: profile.paymentUri,
        qr_image_url: profile.qrImageUrl,
        is_default: true,
      });
      if (result.error) {
        throw result.error;
      }
    }
  }, [user]);

  const uploadPaymentQr = useCallback(async (uri: string, provider: PaymentProfile["provider"], accountHint?: string) => {
    if (!user?.profile) {
      throw new Error("Host profile required");
    }
    let displayUri = uri;
    let storedUri = uri;
    if (supabase) {
      const response = await fetch(uri);
      const blob = await response.blob();
      const path = `${user.id}/${Date.now()}.jpg`;
      const upload = await supabase.storage.from("wallet-qrs").upload(path, blob, {
        contentType: blob.type || "image/jpeg",
        upsert: true,
      });
      if (upload.error) {
        throw upload.error;
      }
      storedUri = upload.data.path;
      const signed = await supabase.storage.from("wallet-qrs").createSignedUrl(storedUri, 3600);
      displayUri = signed.data?.signedUrl ?? uri;
    }
    const storedProfile: PaymentProfile = {
      id: randomId("profile"),
      userId: user.id,
      displayName: user.profile.displayName,
      provider,
      accountHint: accountHint?.trim() || undefined,
      qrImageUrl: storedUri,
      isDefault: true,
    };
    await savePaymentProfile(storedProfile);
    const displayProfile = { ...storedProfile, qrImageUrl: displayUri };
    setTabs((currentTabs) => currentTabs.map((tab) =>
      tab.tab.createdByUserId === user.id ? { ...tab, hostPaymentProfile: displayProfile } : tab,
    ));
    return displayProfile;
  }, [savePaymentProfile, user]);

  const value = useMemo<KkbStoreValue>(() => ({
    activeParticipantIds,
    confirmPayment,
    createDraftTab,
    currentPaymentProfile,
    finalizeTab,
    getPreview,
    getTab,
    importReceiptDraft,
    isRemoteConfigured: isSupabaseConfigured,
    joinTab,
    markPaymentSent,
    publishTab,
    refreshTab,
    removeItem,
    reopenTab,
    savePaymentProfile,
    tabs,
    toggleClaim,
    updateItem,
    updateTabCharges,
    uploadPaymentQr,
  }), [
    activeParticipantIds,
    confirmPayment,
    createDraftTab,
    currentPaymentProfile,
    finalizeTab,
    getPreview,
    getTab,
    importReceiptDraft,
    joinTab,
    markPaymentSent,
    publishTab,
    refreshTab,
    removeItem,
    reopenTab,
    savePaymentProfile,
    tabs,
    toggleClaim,
    updateItem,
    updateTabCharges,
    uploadPaymentQr,
  ]);

  return <KkbStoreContext.Provider value={value}>{children}</KkbStoreContext.Provider>;
}

export function useKkbStore() {
  const context = useContext(KkbStoreContext);
  if (!context) {
    throw new Error("useKkbStore must be used inside KkbStoreProvider");
  }
  return context;
}
