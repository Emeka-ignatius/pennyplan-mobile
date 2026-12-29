import { View, type ViewProps } from "react-native";

/**
 * DESIGN.md cards. `card`: white, 1 px outline, 16 px radius, 16 px padding, no shadow (level 1).
 * `hero`: Deep Blue, 24 px radius, 20 px padding (the Safe-to-Spend card). `tip`: soft orange (Penny's tip, streak).
 * `list`: a card that holds rows (no padding, rows divide themselves).
 */
export type CardVariant = "card" | "hero" | "tip" | "list";

const LOOK: Record<CardVariant, string> = {
  card: "rounded-pp-lg border border-pp-outline bg-pp-surface p-4",
  hero: "rounded-pp-xl bg-pp-hero p-5 dark:border dark:border-pp-outline",
  tip: "rounded-pp-lg bg-pp-brand-container px-4 py-3.5",
  list: "overflow-hidden rounded-pp-lg border border-pp-outline bg-pp-surface",
};

export interface CardProps extends ViewProps {
  variant?: CardVariant;
  className?: string;
}

export function Card({ variant = "card", className, ...rest }: CardProps) {
  return <View {...rest} className={`${LOOK[variant]} ${className ?? ""}`} />;
}
