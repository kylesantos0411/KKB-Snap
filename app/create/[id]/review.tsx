import { useEffect, useState } from "react";
import { Alert, Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import { Plus, Send, Trash2 } from "lucide-react-native";
import { ScreenHeader, StepBar } from "@/components/AppChrome";
import { Button, colors, Field, Panel, SectionTitle } from "@/components/KkbUi";
import { PhoneViewport } from "@/components/PhoneViewport";
import { useHostGate } from "@/hooks/useHostGate";
import { centsToInput, parseCurrencyToCents } from "@/lib/money";
import { useKkbStore } from "@/state/KkbStore";
import { ReceiptItem } from "@/types/domain";

function ItemEditor({
  claimed,
  item,
  onDelete,
  onUpdate,
}: {
  claimed: boolean;
  item: ReceiptItem;
  onDelete: () => void;
  onUpdate: (patch: Partial<ReceiptItem>) => void;
}) {
  const [name, setName] = useState(item.name);
  const [amount, setAmount] = useState(centsToInput(item.totalPriceCents));

  function commit() {
    const totalPriceCents = parseCurrencyToCents(amount);
    onUpdate({
      name: name.trim() || item.name,
      totalPriceCents,
      unitPriceCents: Math.round(totalPriceCents / Math.max(1, item.quantity)),
    });
  }

  return (
    <View style={styles.itemRow}>
      <View style={styles.itemMain}>
        <TextInput onBlur={commit} onChangeText={setName} style={styles.itemName} value={name} />
        <Text style={styles.itemMeta}>{claimed ? "Claimed item · changes affect friends" : "Unclaimed"}</Text>
      </View>
      <TextInput
        keyboardType="decimal-pad"
        onBlur={commit}
        onChangeText={setAmount}
        style={styles.amount}
        value={amount}
      />
      <Pressable accessibilityLabel="Delete item" onPress={onDelete} style={styles.deleteButton}>
        <Trash2 color={colors.coral} size={18} />
      </Pressable>
    </View>
  );
}

export default function ReviewReceiptScreen() {
  const ready = useHostGate();
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { getTab, publishTab, removeItem, updateItem, updateTabCharges } = useKkbStore();
  const tab = getTab(id);
  const [merchantName, setMerchantName] = useState(tab?.tab.merchantName ?? "");
  const [tax, setTax] = useState(centsToInput(tab?.tab.taxCents ?? 0));
  const [service, setService] = useState(centsToInput(tab?.tab.serviceChargeCents ?? 0));
  const [tip, setTip] = useState(centsToInput(tab?.tab.tipCents ?? 0));
  const [newName, setNewName] = useState("");
  const [newAmount, setNewAmount] = useState("");
  const [error, setError] = useState<string>();

  useEffect(() => {
    if (tab) {
      setMerchantName(tab.tab.merchantName);
      setTax(centsToInput(tab.tab.taxCents));
      setService(centsToInput(tab.tab.serviceChargeCents));
      setTip(centsToInput(tab.tab.tipCents));
    }
  }, [tab]);

  if (!ready || !tab) {
    return null;
  }

  async function saveCharges() {
    await updateTabCharges(id, {
      merchantName: merchantName.trim() || "Untitled tab",
      taxCents: parseCurrencyToCents(tax),
      serviceChargeCents: parseCurrencyToCents(service),
      tipCents: parseCurrencyToCents(tip),
    });
  }

  async function deleteItem(item: ReceiptItem) {
    const claimed = tab!.claims.some((claim) => claim.itemId === item.id);
    if (claimed) {
      Alert.alert("Delete claimed item?", "This removes everyone’s claims for this item.", [
        { text: "Cancel", style: "cancel" },
        { text: "Delete", style: "destructive", onPress: () => removeItem(id, item.id) },
      ]);
      return;
    }
    await removeItem(id, item.id);
  }

  async function addItem() {
    if (!newName.trim()) {
      return;
    }
    const amount = parseCurrencyToCents(newAmount);
    await updateItem(id, "new", {
      name: newName.trim(),
      quantity: 1,
      unitPriceCents: amount,
      totalPriceCents: amount,
    });
    setNewName("");
    setNewAmount("");
  }

  async function publish() {
    try {
      setError(undefined);
      await saveCharges();
      await publishTab(id);
      router.replace({ pathname: "/create/[id]/invite", params: { id } });
    } catch (publishError) {
      setError(publishError instanceof Error ? publishError.message : "Unable to publish tab");
    }
  }

  return (
    <PhoneViewport contentContainerStyle={styles.container}>
      <ScreenHeader
        onBack={() => router.replace({
          pathname: tab.tab.status === "draft" ? "/create/[id]/scan" : "/tab/[id]",
          params: { id },
        })}
        onHome={() => router.replace("/dashboard")}
        title="Review receipt"
        subtitle="Correct OCR before inviting friends"
      />
      <StepBar current={2} />
      <Panel>
        <SectionTitle kicker="Bill details" title="Receipt totals" />
        <Field label="Merchant" onBlur={saveCharges} onChangeText={setMerchantName} value={merchantName} />
        <View style={styles.chargeRow}>
          <View style={styles.chargeField}><Field keyboardType="decimal-pad" label="Tax" onBlur={saveCharges} onChangeText={setTax} value={tax} /></View>
          <View style={styles.chargeField}><Field keyboardType="decimal-pad" label="Service" onBlur={saveCharges} onChangeText={setService} value={service} /></View>
          <View style={styles.chargeField}><Field keyboardType="decimal-pad" label="Tip" onBlur={saveCharges} onChangeText={setTip} value={tip} /></View>
        </View>
      </Panel>
      <Panel>
        <SectionTitle kicker="Line items" title={`${tab.items.length} receipt items`} />
        {tab.items.map((item) => (
          <ItemEditor
            claimed={tab.claims.some((claim) => claim.itemId === item.id)}
            item={item}
            key={item.id}
            onDelete={() => deleteItem(item)}
            onUpdate={(patch) => updateItem(id, item.id, patch)}
          />
        ))}
        <View style={styles.addRow}>
          <View style={styles.newName}><Field label="New item" onChangeText={setNewName} value={newName} /></View>
          <View style={styles.newAmount}><Field keyboardType="decimal-pad" label="Amount" onChangeText={setNewAmount} value={newAmount} /></View>
        </View>
        <Button disabled={!newName.trim()} icon={Plus} label="Add item" onPress={addItem} tone="secondary" />
      </Panel>
      <Button icon={Send} label={tab.tab.status === "open" ? "Save changes" : "Publish and invite"} onPress={publish} />
      {error ? <Text style={styles.error}>{error}</Text> : null}
    </PhoneViewport>
  );
}

const styles = StyleSheet.create({
  addRow: {
    flexDirection: "row",
    gap: 10,
  },
  amount: {
    backgroundColor: "#ffffff",
    borderColor: colors.border,
    borderRadius: 8,
    borderWidth: 1,
    color: colors.ink,
    fontSize: 14,
    fontWeight: "800",
    height: 42,
    paddingHorizontal: 8,
    textAlign: "right",
    width: 80,
  },
  chargeField: {
    flex: 1,
  },
  chargeRow: {
    flexDirection: "row",
    gap: 8,
  },
  container: {
    gap: 16,
    padding: 20,
    paddingBottom: 34,
  },
  deleteButton: {
    alignItems: "center",
    height: 42,
    justifyContent: "center",
    width: 30,
  },
  error: {
    color: colors.coral,
    fontWeight: "700",
  },
  itemMain: {
    flex: 1,
  },
  itemMeta: {
    color: colors.muted,
    fontSize: 11,
    fontWeight: "700",
  },
  itemName: {
    color: colors.ink,
    fontSize: 15,
    fontWeight: "900",
    padding: 0,
  },
  itemRow: {
    alignItems: "center",
    backgroundColor: "#fffef9",
    borderColor: colors.border,
    borderRadius: 8,
    borderWidth: 1,
    flexDirection: "row",
    gap: 8,
    padding: 10,
  },
  newAmount: {
    width: 110,
  },
  newName: {
    flex: 1,
  },
});
