import { supabase } from "./supabase";
import { realtimeTables } from "./realtimeConfig";

let subscriptionId = 0;

export function subscribeToTabChanges(tabId: string, onChange: () => void) {
  const client = supabase;

  if (!client) {
    return () => undefined;
  }

  subscriptionId += 1;
  const channel = client.channel(`tab:${tabId}:${subscriptionId}`);

  for (const table of realtimeTables) {
    channel.on(
      "postgres_changes",
      {
        event: "*",
        schema: "public",
        table,
        filter: table === "tabs" ? `id=eq.${tabId}` : `tab_id=eq.${tabId}`,
      },
      onChange,
    );
  }

  channel.subscribe();

  return () => {
    void client.removeChannel(channel);
  };
}
