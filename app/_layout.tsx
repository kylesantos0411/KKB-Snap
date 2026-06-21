import { Stack } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { KkbStoreProvider } from "@/state/KkbStore";
import { AuthProvider } from "@/state/AuthProvider";

export default function RootLayout() {
  return (
    <AuthProvider>
      <KkbStoreProvider>
        <StatusBar style="dark" />
        <Stack screenOptions={{ headerShown: false }} />
      </KkbStoreProvider>
    </AuthProvider>
  );
}
