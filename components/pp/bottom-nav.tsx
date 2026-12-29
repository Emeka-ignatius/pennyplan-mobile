import { memo } from "react";
import { Pressable, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { ArrowLeftRight, ChartNoAxesCombined, FileText, LayoutDashboard, NotebookText, Plus, SlidersHorizontal, SquareChartGantt, type LucideIcon } from "@/components/ui/icons";
import { BUSINESS_ONLY_NAV } from "@/components/ui/pending-decisions";
import { Text } from "@/components/ui/text";
import { businessWords } from "@/lib/messages-native/business-copy";
import { homeCopy } from "@/lib/lang/words";
import type { Lang } from "@/lib/lang/messages";
import { usePalette } from "@/theme/palette";

/**
 * DESIGN.md bottom nav: 64 px + the safe area, five slots, 24 px icons with 12 px labels always shown. The active item is
 * orange with a 4 px orange dot above; the centre ＋ is a 60 px orange button raised 12 px above the bar.
 *
 * - `personal`: Home · Activity · ＋ · Insights · Budgets
 * - `business` (a person with both, B1-BusinessHome): Home · Activity · ＋ · Insights · Budgets, as the artboards draw it (owner,
 *   Dec 2026: "exactly the way it is"). The header's Personal | Business switch is the way between the sides; on the business side
 *   Insights opens the business report and Budgets the personal Budgets (see components/business/business-tabs.tsx).
 * - `business-only` (SPEC 13.1 item 3, pending): Home · Activity · ＋ · Report · Settings
 *
 * Icons (owner's pick, Dec 2026): Home `LayoutDashboard`, Activity `NotebookText` (a money diary), Insights
 * `ChartNoAxesCombined`, Budgets `SquareChartGantt` (progress bars: a plan, never a pot of money). All closed shapes, so
 * the active 15 % tint fills them cleanly.
 *
 * The screen owns navigation: `onNavigate(key)` and `onAdd()`. Words come from `lib/messages`.
 */
export type NavVariant = "personal" | "business" | "business-only";
export type NavKey = "home" | "activity" | "insights" | "budgets" | "report" | "personal" | "settings";

export interface Item {
  key: NavKey;
  icon: LucideIcon;
  label: (lang: Lang) => string;
}

export const NAV_ITEM: Record<NavKey, Item> = {
  home: { key: "home", icon: LayoutDashboard, label: (l) => homeCopy(l).navHome },
  activity: { key: "activity", icon: NotebookText, label: (l) => homeCopy(l).navActivity },
  insights: { key: "insights", icon: ChartNoAxesCombined, label: (l) => homeCopy(l).navInsights },
  budgets: { key: "budgets", icon: SquareChartGantt, label: (l) => homeCopy(l).navBudgets },
  report: { key: "report", icon: FileText, label: (l) => homeCopy(l).navReport },
  personal: { key: "personal", icon: ArrowLeftRight, label: (l) => homeCopy(l).navPersonal },
  settings: { key: "settings", icon: SlidersHorizontal, label: (l) => homeCopy(l).navSettings },
};

const businessOnly = BUSINESS_ONLY_NAV.filter((k) => k !== "add") as NavKey[];

/** The four places around the ＋, in order (two left, two right). */
export const NAV_ITEMS: Record<NavVariant, NavKey[]> = {
  personal: ["home", "activity", "insights", "budgets"],
  business: ["home", "activity", "insights", "budgets"],
  "business-only": businessOnly,
};

export interface BottomNavProps {
  variant?: NavVariant;
  active: NavKey | null;
  onNavigate: (key: NavKey) => void;
  onAdd: () => void;
  lang?: Lang;
}

const NavItem = memo(function NavItem({ item, active, onPress, lang }: { item: Item; active: boolean; onPress: (k: NavKey) => void; lang: Lang }) {
  const { colour, tint } = usePalette();
  const Icon = item.icon;
  const label = item.label(lang);
  return (
    <Pressable
      accessibilityRole="tab"
      accessibilityLabel={label}
      accessibilityState={{ selected: active }}
      onPress={() => onPress(item.key)}
      className="h-nav flex-1 items-center justify-center gap-0.5"
      testID={`nav-${item.key}`}
    >
      {active ? <View className="absolute top-1 h-1 w-1 rounded-full bg-pp-brand" /> : null}
      <Icon size={24} strokeWidth={1.75} color={colour(active ? "brand" : "ink-muted")} fill={active ? tint("brand", 0.15) : "none"} />
      <Text variant="label-sm" className={active ? "text-pp-brand" : "text-pp-ink-muted"} numberOfLines={1}>
        {label}
      </Text>
    </Pressable>
  );
});

export const BottomNav = memo(function BottomNav({ variant = "personal", active, onNavigate, onAdd, lang = "EN" }: BottomNavProps) {
  const { colour } = usePalette();
  const insets = useSafeAreaInsets();
  const copy = homeCopy(lang);
  const [a, b, c, d] = NAV_ITEMS[variant].map((k) => NAV_ITEM[k]);
  // "Personal" in the business bar is the way back, never "you are here".
  const isActive = (k: NavKey) => k === active && k !== "personal";
  const addLabel = variant === "personal" ? copy.addTitle : businessWords(lang).addToBusiness;
  return (
    <View accessibilityRole="tablist" accessibilityLabel={copy.navMain} className="flex-row border-t border-pp-outline bg-pp-surface shadow-pp-2" style={{ paddingBottom: insets.bottom }}>
      <NavItem item={a} active={isActive(a.key)} onPress={onNavigate} lang={lang} />
      <NavItem item={b} active={isActive(b.key)} onPress={onNavigate} lang={lang} />
      <View className="h-nav flex-1 items-center">
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={addLabel}
          onPress={onAdd}
          className="-mt-3 h-fab w-fab items-center justify-center rounded-full bg-pp-brand shadow-pp-2 active:bg-pp-brand-pressed"
          testID="nav-add"
        >
          <Plus size={28} strokeWidth={2.2} color={colour("on-brand")} />
        </Pressable>
        <Text variant="label-sm" className="absolute bottom-0.5 text-pp-ink-muted" importantForAccessibility="no">
          {copy.navAdd}
        </Text>
      </View>
      <NavItem item={c} active={isActive(c.key)} onPress={onNavigate} lang={lang} />
      <NavItem item={d} active={isActive(d.key)} onPress={onNavigate} lang={lang} />
    </View>
  );
});
