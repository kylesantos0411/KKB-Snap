import "react-native-url-polyfill/auto";

import AsyncStorage from "@react-native-async-storage/async-storage";
import { createClient } from "@supabase/supabase-js";

const supabaseUrl = process.env.EXPO_PUBLIC_SUPABASE_URL;
const supabaseAnonKey = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY;

export const isSupabaseConfigured = Boolean(supabaseUrl && supabaseAnonKey);

export const supabase = isSupabaseConfigured
  ? createClient(supabaseUrl!, supabaseAnonKey!, {
      auth: {
        autoRefreshToken: true,
        detectSessionInUrl: false,
        persistSession: true,
        storage: AsyncStorage,
      },
    })
  : undefined;

export async function ensureAnonymousSession() {
  if (!supabase) {
    return undefined;
  }

  const existing = await supabase.auth.getSession();
  if (existing.data.session) {
    return existing.data.session;
  }

  const created = await supabase.auth.signInAnonymously();
  if (created.error) {
    throw created.error;
  }

  return created.data.session;
}
