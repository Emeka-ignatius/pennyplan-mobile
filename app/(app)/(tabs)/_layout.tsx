import { useQuery } from "@tanstack/react-query";
import { Redirect, router, Tabs } from "expo-router";
import { View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { usePersonalSide } from "@/components/business/personal-side";
import { AppHeader } from "@/components/pp/app-header";
import { BottomNav, type NavKey } from "@/components/pp/bottom-nav";
import { RouteError } from "@/components/shell/route-error";
import { syncPressFor } from "@/components/shell/sync-press";
import { usePhone } from "@/lib/auth/phone";
import type { Lang } from "@/lib/messages/messages";
import { meQuery } from "@/lib/queries/me";

/**
 * The personal tabs (Main.dc.html): Home · Activity · ＋ · Insights · Budgets, under the shared AppHeader (sync mark,
 * avatar → Settings). Each tab is its own folder with its own Stack, so its agent adds screens there without touching
 * this file. Business mode (components/business/personal-side.tsx) adds only: a business-only account goes to the business
 * screens, someone with both gets the Personal | Business switch on Home, and the once-only "Business mode is new" pop-up.
 */
export const ErrorBoundary = RouteError;

const TABS: NavKey[] = ["home", "activity", "insights", "budgets"];

export const initialsOf = (name: string | null | undefined): string => {
  const parts = (name ?? "").trim().split(/\s+/).filter(Boolean);
  return parts.length === 0 ? "" : (parts[0][0] + (parts.length > 1 ? parts[parts.length - 1][0] : "")).toUpperCase();
};

export default function TabsLayout() {
  const insets = useSafeAreaInsets();
  const phone = usePhone();
  const me = useQuery(meQuery);
  const lang: Lang = me.data?.language === "PCM" ? "PCM" : "EN";
  const business = usePersonalSide(lang);

  if (business.toBusiness) return <Redirect href="/business" />;
  if (business.waiting) return <View className="flex-1 bg-pp-canvas" testID="tabs-waiting" />;

  return (
    <View className="flex-1 bg-pp-canvas">
      <View className="bg-pp-surface" style={{ paddingTop: insets.top }}>
        <AppHeader sync={phone.sync} pending={phone.pending} refused={phone.refused} onSyncPress={syncPressFor(phone.sync)} initials={initialsOf(me.data?.name)} onAccountPress={() => router.push("/settings")} leading={business.leading} lang={lang} />
      </View>
      <Tabs
        screenOptions={{ headerShown: false }}
        tabBar={({ state }) => {
          const active = state.routes[state.index]?.name as NavKey | undefined;
          return (
            <BottomNav
              variant="personal"
              active={active && TABS.includes(active) ? active : null}
              onNavigate={(key) => router.navigate(`/${key}` as "/home")}
              onAdd={() => router.push("/add")}
              lang={lang}
            />
          );
        }}
      >
        <Tabs.Screen name="home" />
        <Tabs.Screen name="activity" />
        <Tabs.Screen name="insights" />
        <Tabs.Screen name="budgets" />
      </Tabs>
      {business.extras}
    </View>
  );
}
