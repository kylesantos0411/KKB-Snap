import { useEffect, useState } from "react";
import { useLocalSearchParams, useRouter } from "expo-router";
import { DoorOpen, Search } from "lucide-react-native";
import { StyleSheet, Text, View } from "react-native";
import { ScreenHeader } from "@/components/AppChrome";
import { Button, colors, Field, Panel, Pill, SectionTitle } from "@/components/KkbUi";
import { PhoneViewport } from "@/components/PhoneViewport";
import { useAuth } from "@/state/AuthProvider";
import { useKkbStore } from "@/state/KkbStore";
import { TabPreview } from "@/types/domain";

export default function JoinScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ invite?: string }>();
  const { user } = useAuth();
  const { getPreview, joinTab } = useKkbStore();
  const [code, setCode] = useState(params.invite ?? "");
  const [displayName, setDisplayName] = useState(user?.profile?.displayName ?? "");
  const [preview, setPreview] = useState<TabPreview>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();

  useEffect(() => {
    if (params.invite) {
      lookup(params.invite);
    }
  }, [params.invite]);

  async function lookup(value = code) {
    try {
      setBusy(true);
      setError(undefined);
      const result = await getPreview(value);
      if (!result) {
        setPreview(undefined);
        setError("Open tab not found");
        return;
      }
      setPreview(result);
      setCode(result.inviteCode);
    } finally {
      setBusy(false);
    }
  }

  async function join() {
    try {
      setBusy(true);
      setError(undefined);
      const tabId = await joinTab(code, displayName);
      router.replace({ pathname: "/tab/[id]", params: { id: tabId } });
    } catch (joinError) {
      setError(joinError instanceof Error ? joinError.message : "Unable to join tab");
    } finally {
      setBusy(false);
    }
  }

  return (
    <PhoneViewport contentContainerStyle={styles.container}>
      <ScreenHeader
        onBack={() => router.replace(user?.profile ? "/dashboard" : "/")}
        title="Join a tab"
        subtitle="No account required"
      />
      <Panel>
        <SectionTitle kicker="Invite" title="Find the table" />
        <View style={styles.codeRow}>
          <View style={styles.codeField}>
            <Field
              autoCapitalize="characters"
              label="Invite code"
              onChangeText={(value) => {
                setCode(value.toUpperCase());
                setPreview(undefined);
              }}
              value={code}
            />
          </View>
          <Button disabled={busy || !code.trim()} icon={Search} label="Find" onPress={() => lookup()} />
        </View>
      </Panel>
      {preview ? (
        <Panel>
          <View style={styles.previewTitle}>
            <View style={styles.previewInfo}>
              <SectionTitle kicker="Tab preview" title={preview.merchantName} />
              <Text style={styles.meta}>Hosted by {preview.hostName}</Text>
              <Text style={styles.meta}>{preview.participantCount} people joined</Text>
            </View>
            <Pill label={preview.status} tone={preview.status === "open" ? "green" : "yellow"} />
          </View>
          <Field
            autoCapitalize="words"
            label="Your display name"
            onChangeText={setDisplayName}
            value={displayName}
          />
          <Button
            disabled={busy || !displayName.trim() || preview.status !== "open"}
            icon={DoorOpen}
            label="Join and claim items"
            onPress={join}
          />
        </Panel>
      ) : null}
      {error ? <Text style={styles.error}>{error}</Text> : null}
    </PhoneViewport>
  );
}

const styles = StyleSheet.create({
  codeField: {
    flex: 1,
  },
  codeRow: {
    alignItems: "flex-end",
    flexDirection: "row",
    gap: 10,
  },
  container: {
    gap: 16,
    padding: 20,
  },
  error: {
    color: colors.coral,
    fontWeight: "700",
  },
  meta: {
    color: colors.muted,
    fontSize: 13,
    fontWeight: "700",
  },
  previewInfo: {
    flex: 1,
    gap: 3,
  },
  previewTitle: {
    alignItems: "flex-start",
    flexDirection: "row",
    gap: 10,
  },
});
