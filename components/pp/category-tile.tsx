import { memo } from "react";
import { View } from "react-native";

import {
  Backpack,
  BadgePercent,
  Bike,
  Boxes,
  Briefcase,
  BusFront,
  CarTaxiFront,
  CircleEllipsis,
  CirclePlus,
  CookingPot,
  Gift,
  HandCoins,
  HandHeart,
  Handshake,
  HeartHandshake,
  KeyRound,
  MapPinned,
  Pill,
  PlugZap,
  Route,
  ShoppingBasket,
  SmartphoneCharging,
  Store,
  UsersRound,
  type LucideIcon,
} from "@/components/ui/icons";
import { type TokenColour } from "@/theme/colors";
import { usePalette } from "@/theme/palette";

/**
 * One icon per category, the same map as the web's `components/category-icons.tsx` (DESIGN.md "Iconography"); no icon
 * means two things (category-tile.test.tsx). Chosen by category KEY, never by the API's generic `icon` string.
 * Colours are the `pp-cat-*` tokens; the tile tints them at 12% (DESIGN.md "Shapes").
 */
type Colour = "food" | "transport" | "airtime" | "given" | "bills" | "ajo" | "shopping" | "charges" | "income";

export interface CategoryVisual {
  icon: LucideIcon;
  colour: Colour;
}

export const CATEGORY_VISUALS: Record<string, CategoryVisual> = {
  food: { icon: CookingPot, colour: "food" },
  transport: { icon: Route, colour: "transport" },
  transport_bus: { icon: BusFront, colour: "transport" },
  transport_keke: { icon: CarTaxiFront, colour: "transport" },
  transport_okada: { icon: Bike, colour: "transport" },
  transport_ride_hailing: { icon: MapPinned, colour: "transport" },
  airtime_data: { icon: SmartphoneCharging, colour: "airtime" },
  money_given: { icon: HandCoins, colour: "given" },
  money_given_family: { icon: UsersRound, colour: "given" },
  money_given_gifts: { icon: Gift, colour: "given" },
  religious_giving: { icon: HandHeart, colour: "given" },
  pos_bank_charges: { icon: BadgePercent, colour: "charges" },
  ajo_contributions: { icon: Handshake, colour: "ajo" },
  rent: { icon: KeyRound, colour: "bills" },
  utilities: { icon: PlugZap, colour: "bills" },
  health: { icon: Pill, colour: "bills" },
  school_fees: { icon: Backpack, colour: "shopping" },
  business_stock: { icon: Boxes, colour: "shopping" },
  shopping: { icon: ShoppingBasket, colour: "shopping" },
  other_expense: { icon: CircleEllipsis, colour: "charges" },
  salary_wages: { icon: Briefcase, colour: "income" },
  business_sales: { icon: Store, colour: "income" },
  gifts_received: { icon: HeartHandshake, colour: "income" },
  other_income: { icon: CirclePlus, colour: "income" },
};

/** The token each category colour is drawn in. */
export const CATEGORY_TOKEN: Record<Colour, TokenColour> = {
  food: "cat-food",
  transport: "cat-transport",
  airtime: "cat-airtime",
  given: "cat-given",
  bills: "cat-bills",
  ajo: "cat-ajo",
  shopping: "cat-shopping",
  charges: "cat-charges",
  income: "income",
};

/** DESIGN.md: category icon tiles are tinted at 12% of the category colour (18% in dark: `usePalette().tileAlpha`). */
export const TILE_TINT = 0.12;

export type EntryType = "EXPENSE" | "INCOME";

/** Built-in categories have ids like "cat_food". Custom ones don't, and get the plain "other" look. */
export const categoryKeyFromId = (id: string | null | undefined): string | null => (id && id.startsWith("cat_") ? id.slice(4) : null);

export function visualFor(categoryId: string | null | undefined, type: EntryType): CategoryVisual {
  const key = categoryKeyFromId(categoryId);
  return (key && CATEGORY_VISUALS[key]) || CATEGORY_VISUALS[type === "INCOME" ? "other_income" : "other_expense"];
}

/** The colour token a category is drawn in (charts, breakdown bars). */
export const categoryToken = (categoryId: string | null | undefined, type: EntryType): TokenColour => CATEGORY_TOKEN[visualFor(categoryId, type).colour];

export interface CategoryTileProps {
  categoryId: string | null | undefined;
  type: EntryType;
  /** 40 by default (DESIGN.md); the Confirm Card uses 48 */
  size?: 40 | 48;
}

/** The rounded-square tile: the icon in the category colour on a 12% tint (dark: the dark category colour on 18%). Decorative; the category name is always shown beside it. */
export const CategoryTile = memo(function CategoryTile({ categoryId, type, size = 40 }: CategoryTileProps) {
  const { colour, tint, tileAlpha } = usePalette();
  const { icon: Icon, colour: c } = visualFor(categoryId, type);
  const token = CATEGORY_TOKEN[c];
  return (
    <View
      accessible={false}
      importantForAccessibility="no-hide-descendants"
      className={`items-center justify-center rounded-pp-md ${size === 48 ? "h-12 w-12" : "h-10 w-10"}`}
      style={{ backgroundColor: tint(token, tileAlpha) }}
    >
      <Icon size={22} strokeWidth={1.75} color={colour(token)} />
    </View>
  );
});
