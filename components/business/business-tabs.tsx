import { Redirect, router, Tabs, usePathname } from "expo-router";
import { View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { AppHeader } from "@/components/pp/app-header";
import { BottomNav, type NavKey } from "@/components/pp/bottom-nav";
import { useLang } from "@/components/home/hooks";
import { syncPressFor } from "@/components/shell/sync-press";
import { usePhone } from "@/lib/auth/phone";
import { useMe } from "@/lib/queries/me";

import { ModeSwitch } from "./mode-switch";
import { useAppSide } from "./use-app-side";

/** The avatar's letters ("AO"), as the personal tabs layout works them out (not imported from it: that file imports this one). */
const initialsOf = (name: string | null | undefined): string => {
  const parts = (name ?? "").trim().split(/\s+/).filter(Boolean);
  return parts.length === 0 ? "" : (parts[0][0] + (parts.length > 1 ? parts[parts.length - 1][0] : "")).toUpperCase();
};

/** The tab routes of app/(app)/business/(tabs) and the nav item each one lights. */
const ACTIVE: Record<string, NavKey> = { index: "home", activity: "activity" };

/**
 * Where each business nav item goes, as the artboards draw it (owner, Dec 2026):
 *  - both (B1-BusinessHome):           Home · Activity · ＋ · Insights · Budgets. Insights is the business report (the business side's
 *    insights); Budgets is the personal Budgets (a business has no budgets), so it crosses to the personal side.
 *  - business-only (B2-BusinessOnlyHome): Home · Activity · ＋ · Report · Settings (Business settings, B2-BusinessSettings).
 * The report and Business settings are pages above the tabs (a back arrow, no bottom bar), as B2-Report draws them.
 */
export function businessNavTarget(key: NavKey): string {
  switch (key) {
    case "home":
      return "/business";
    case "activity":
      return "/business/activity";
    case "report":
    case "insights":
      return "/business/report";
    case "settings":
      return "/business/settings";
    case "budgets":
      return "/budgets";
    default:
      return "/home";
  }
}

/** Pages pushed above the tabs (the back arrow returns); the rest are tabs, switched in place. */
const PUSHED = new Set<NavKey>(["report", "insights", "settings"]);

/**
 * The frame around the business screens: the AppHeader (the Personal | Business switch on the business Home for someone with both,
 * as the web puts it on the two Homes; otherwise the PennyPlan mark) and the business BottomNav, whose ＋ adds to the business. Someone with no business
 * (turned off on another phone, or never made) is sent to the personal Home, as the web does. A business-only person whose business
 * is turned off stays here on the paused screen, with no bottom bar (see `pausedOnly`).
 */
export function BusinessTabs() {
  const insets = useSafeAreaInsets();
  const phone = usePhone();
  const me = useMe();
  const lang = useLang();
  const { side, my } = useAppSide();
  const pathname = usePathname();

  if (my.status === "off") return <Redirect href="/home" />;
  const only = side === "business-only";
  // A business-only person with the business turned off: every tab shows the same "Your business is turned off" screen and the ＋ has
  // nothing to add to, so the bar is left out until it is back on. Settings stays one tap away (the avatar, and the screen's button).
  const pausedOnly = only && my.status === "paused";

  return (
    <View className="flex-1 bg-pp-canvas">
      <View className="bg-pp-surface" style={{ paddingTop: insets.top }}>
        <AppHeader
          sync={phone.sync}
          pending={phone.pending}
          refused={phone.refused}
          onSyncPress={syncPressFor(phone.sync)}
          initials={initialsOf(me.data?.name)}
          onAccountPress={() => router.push("/settings")}
          leading={only || my.status !== "on" || (pathname !== "/business" && pathname !== "/business/activity") ? undefined : <ModeSwitch current="business" onPersonal={() => router.navigate("/home")} onBusiness={() => router.navigate("/business")} lang={lang} />}
          lang={lang}
        />
      </View>
      <Tabs
        screenOptions={{ headerShown: false }}
        tabBar={({ state }) => {
          if (pausedOnly) return null;
          const route = state.routes[state.index]?.name;
          return (
            <BottomNav
              variant={only ? "business-only" : "business"}
              active={(route && ACTIVE[route]) || null}
              onNavigate={(key) => (PUSHED.has(key) ? router.push(businessNavTarget(key) as "/business/report") : router.navigate(businessNavTarget(key) as "/business"))}
              onAdd={() => router.push("/business/add")}
              lang={lang}
            />
          );
        }}
      >
        <Tabs.Screen name="index" />
        <Tabs.Screen name="activity" />
      </Tabs>
    </View>
  );
}
