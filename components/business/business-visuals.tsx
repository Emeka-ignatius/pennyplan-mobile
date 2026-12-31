import { memo } from "react";
import { Pressable, View } from "react-native";

import {
  ArrowDownToLine,
  ArrowUpFromLine,
  Bike,
  CircleEllipsis,
  CirclePercent,
  Droplet,
  Flame,
  Hammer,
  KeyRound,
  Megaphone,
  Package,
  PackageX,
  ShoppingBag,
  SprayCan,
  Store,
  Ticket,
  Truck,
  UsersRound,
  Wifi,
  Wrench,
  Zap,
  type LucideIcon,
} from "@/components/ui/icons";
import { Text } from "@/components/ui/text";
import type { BusinessCategory, BusinessKind } from "@/lib/business/business-fields";
import type { TokenColour } from "@/theme/colors";
import { usePalette } from "@/theme/palette";

/**
 * How a business entry looks (B1-AddCost's tiles, B1-BusinessHome / B1-BusinessActivity rows): an icon in a colour, drawn on a
 * 12% tint (18% in dark, `tileAlpha`). The colours are the `cat-*` tokens the artboards use, the same as the web's
 * business-visuals.tsx and DESIGN.md (Iconography, Business): Stock and Packaging indigo (cost of goods), Spoilage orange,
 * Transport and Delivery blue, Rent, Gas & fuel, Light & power and Water teal, Data & airtime and Marketing violet, Staff pink,
 * Supplies amber, Equipment, Repairs, Fees, Levies and Other slate. A sale is the green shop, money put in teal (arrow in), money
 * taken out slate (arrow out).
 */
export interface BusinessVisual {
  icon: LucideIcon;
  colour: TokenColour;
}

export const COST_VISUALS: Record<BusinessCategory, BusinessVisual> = {
  STOCK: { icon: Package, colour: "cat-shopping" },
  PACKAGING: { icon: ShoppingBag, colour: "cat-shopping" },
  SPOILAGE: { icon: PackageX, colour: "cat-food" },
  TRANSPORT: { icon: Truck, colour: "cat-transport" },
  DELIVERY: { icon: Bike, colour: "cat-transport" },
  RENT: { icon: KeyRound, colour: "cat-bills" },
  STAFF: { icon: UsersRound, colour: "cat-given" },
  UTILITIES: { icon: Flame, colour: "cat-bills" },
  ELECTRICITY: { icon: Zap, colour: "cat-bills" },
  WATER: { icon: Droplet, colour: "cat-bills" },
  DATA_AIRTIME: { icon: Wifi, colour: "cat-airtime" },
  EQUIPMENT: { icon: Wrench, colour: "cat-charges" },
  REPAIRS: { icon: Hammer, colour: "cat-charges" },
  SUPPLIES: { icon: SprayCan, colour: "cat-ajo" },
  MARKETING: { icon: Megaphone, colour: "cat-airtime" },
  FEES: { icon: CirclePercent, colour: "cat-charges" },
  LEVIES: { icon: Ticket, colour: "cat-charges" },
  OTHER: { icon: CircleEllipsis, colour: "cat-charges" },
};

/**
 * The order of the cost tiles (B1-AddCost; owner, 29–30 Dec 2026; the same as the web), four to a row: the everyday costs first,
 * Other always last. Stock, Packaging, Transport, Delivery & dispatch · Gas & fuel, Light & power, Data & airtime, Rent · Staff,
 * Repairs, Equipment, Supplies · Marketing, Water, Levies & tax, Fees · Spoilage, Other.
 */
export const COST_TILE_ORDER: readonly BusinessCategory[] = [
  "STOCK",
  "PACKAGING",
  "TRANSPORT",
  "DELIVERY",
  "UTILITIES",
  "ELECTRICITY",
  "DATA_AIRTIME",
  "RENT",
  "STAFF",
  "REPAIRS",
  "EQUIPMENT",
  "SUPPLIES",
  "MARKETING",
  "WATER",
  "LEVIES",
  "FEES",
  "SPOILAGE",
  "OTHER",
];

export const KIND_VISUALS: Record<Exclude<BusinessKind, "COST">, BusinessVisual> = {
  SALE: { icon: Store, colour: "income" },
  CAPITAL_IN: { icon: ArrowDownToLine, colour: "cat-bills" },
  OWNER_DRAW: { icon: ArrowUpFromLine, colour: "cat-charges" },
};

/** A category this build does not know yet (one the API adds later, synced from the web) is drawn as Other, never a crash. */
export const businessVisual = (e: { businessKind?: BusinessKind | null; businessCategory?: BusinessCategory | null }): BusinessVisual =>
  e.businessKind === "COST" || !e.businessKind ? (COST_VISUALS[e.businessCategory ?? "OTHER"] ?? COST_VISUALS.OTHER) : KIND_VISUALS[e.businessKind];

/** Fixed sizes in style, not classes: a squeezed parent must never narrow the square (seen on the phone, 29 Dec 2026). */
const ICON_32 = { width: 32, height: 32, flexShrink: 0 } as const;
const ICON_40 = { width: 40, height: 40, flexShrink: 0 } as const;
/** A cost tile is at least 72 px tall and grows to its row's height, so a name on two lines never makes a ragged row. */
const COST_TILE = { minHeight: 72, flexGrow: 1, paddingVertical: 6, paddingHorizontal: 2 } as const;
const COST_NAME = { textAlign: "center", alignSelf: "stretch" } as const;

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
 * One cost tile in the "What was it for?" grid (B1-AddCost): at least 72 px tall, the 32 px icon tile above the name. A long name
 * ("Delivery & dispatch") wraps to a second line rather than being cut off, and every tile in a row keeps the same height (the
 * web's grid, 30 Dec 2026). Picked: a 2 px navy border on the sunken grey (dark: the selected border on navy); not picked: a 1 px
 * outline on white.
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
      style={COST_TILE}
      className={`items-center justify-center gap-[3px] rounded-pp-md ${selected ? "border-2 border-pp-navy bg-pp-sunken dark:border-pp-selected-border dark:bg-pp-navy" : `border bg-pp-surface active:bg-pp-sunken ${warn ? "border-pp-warning" : "border-pp-outline"}`}`}
      testID={`biz-cat-${category}`}
    >
      <View className="items-center justify-center rounded-pp-sm" style={[ICON_32, { backgroundColor: tint(visual.colour, tileAlpha) }]}>
        <Icon size={18} strokeWidth={1.75} color={colour(visual.colour)} />
      </View>
      <Text variant="label-sm" weight="semibold" numberOfLines={2} style={COST_NAME} className={selected ? "text-pp-ink dark:text-pp-on-navy" : "text-pp-ink"}>
        {label}
      </Text>
    </Pressable>
  );
});
