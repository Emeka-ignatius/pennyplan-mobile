import { memo } from "react";
import { Pressable, View } from "react-native";

import {
  ArrowDownToLine,
  ArrowUpFromLine,
  CircleEllipsis,
  CirclePercent,
  Flame,
  KeyRound,
  Megaphone,
  Package,
  ShoppingBag,
  Store,
  Truck,
  UsersRound,
  Wrench,
  type LucideIcon,
} from "@/components/ui/icons";
import { Text } from "@/components/ui/text";
import type { BusinessCategory, BusinessKind } from "@/lib/business/business-fields";
import type { TokenColour } from "@/theme/colors";
import { usePalette } from "@/theme/palette";

/**
 * How a business entry looks (B1-AddCost's tiles, B1-BusinessHome / B1-BusinessActivity rows): an icon in a colour, drawn on a
 * 12% tint (18% in dark, `tileAlpha`). The colours are the `cat-*` tokens the artboards use (Stock and Packaging indigo,
 * Transport blue, Gas & fuel and Rent teal, Staff pink, Marketing violet, Equipment, Fees and Other slate). A sale is the green
 * shop, money put in teal (arrow in), money taken out slate (arrow out).
 */
export interface BusinessVisual {
  icon: LucideIcon;
  colour: TokenColour;
}

export const COST_VISUALS: Record<BusinessCategory, BusinessVisual> = {
  STOCK: { icon: Package, colour: "cat-shopping" },
  PACKAGING: { icon: ShoppingBag, colour: "cat-shopping" },
  TRANSPORT: { icon: Truck, colour: "cat-transport" },
  UTILITIES: { icon: Flame, colour: "cat-bills" },
  RENT: { icon: KeyRound, colour: "cat-bills" },
  STAFF: { icon: UsersRound, colour: "cat-given" },
  EQUIPMENT: { icon: Wrench, colour: "cat-charges" },
  MARKETING: { icon: Megaphone, colour: "cat-airtime" },
  FEES: { icon: CirclePercent, colour: "cat-charges" },
  OTHER: { icon: CircleEllipsis, colour: "cat-charges" },
};

/** The order of the cost tiles (B1-AddCost): Stock, Packaging, Transport, Gas & fuel, Rent, Staff, Equipment, Marketing, Fees, Other. */
export const COST_TILE_ORDER: readonly BusinessCategory[] = ["STOCK", "PACKAGING", "TRANSPORT", "UTILITIES", "RENT", "STAFF", "EQUIPMENT", "MARKETING", "FEES", "OTHER"];

export const KIND_VISUALS: Record<Exclude<BusinessKind, "COST">, BusinessVisual> = {
  SALE: { icon: Store, colour: "income" },
  CAPITAL_IN: { icon: ArrowDownToLine, colour: "cat-bills" },
  OWNER_DRAW: { icon: ArrowUpFromLine, colour: "cat-charges" },
};

export const businessVisual = (e: { businessKind?: BusinessKind | null; businessCategory?: BusinessCategory | null }): BusinessVisual =>
  e.businessKind === "COST" || !e.businessKind ? COST_VISUALS[e.businessCategory ?? "OTHER"] : KIND_VISUALS[e.businessKind];

/** Fixed sizes in style, not classes: a squeezed parent must never narrow the square (seen on the phone, 29 Dec 2026). */
const ICON_32 = { width: 32, height: 32, flexShrink: 0 } as const;
const ICON_40 = { width: 40, height: 40, flexShrink: 0 } as const;

/** The 40 px rounded tile of a business row. Decorative: the row says what it is in words. */
export const BusinessTile = memo(function BusinessTile({ visual }: { visual: BusinessVisual }) {
  const { colour, tint, tileAlpha } = usePalette();
  const Icon = visual.icon;
  return (
    <View accessible={false} importantForAccessibility="no-hide-descendants" className="items-center justify-center rounded-pp-md" style={[ICON_40, { backgroundColor: tint(visual.colour, tileAlpha) }]}>
      <Icon size={22} strokeWidth={1.75} color={colour(visual.colour)} />
    </View>
  );
});

/**
 * One cost tile in the "What was it for?" grid (B1-AddCost): 64 px tall, the 32 px icon tile above the name. Picked: a 2 px navy
 * border on the sunken grey (dark: the selected border on navy); not picked: a 1 px outline on white.
 */
export const CostTile = memo(function CostTile({ category, label, selected, onPick, warn = false }: { category: BusinessCategory; label: string; selected: boolean; onPick: (c: BusinessCategory) => void; warn?: boolean }) {
  const { colour, tint, tileAlpha } = usePalette();
  const visual = COST_VISUALS[category];
  const Icon = visual.icon;
  return (
    <Pressable
      onPress={() => onPick(category)}
      accessibilityRole="radio"
      accessibilityLabel={label}
      accessibilityState={{ checked: selected }}
      className={`h-16 items-center justify-center gap-[3px] rounded-pp-md px-0.5 ${selected ? "border-2 border-pp-navy bg-pp-sunken dark:border-pp-selected-border dark:bg-pp-navy" : `border bg-pp-surface active:bg-pp-sunken ${warn ? "border-pp-warning" : "border-pp-outline"}`}`}
      testID={`biz-cat-${category}`}
    >
      <View className="items-center justify-center rounded-pp-sm" style={[ICON_32, { backgroundColor: tint(visual.colour, tileAlpha) }]}>
        <Icon size={18} strokeWidth={1.75} color={colour(visual.colour)} />
      </View>
      <Text variant="label-sm" weight="semibold" numberOfLines={1} className={selected ? "text-pp-ink dark:text-pp-on-navy" : "text-pp-ink"}>
        {label}
      </Text>
    </Pressable>
  );
});
