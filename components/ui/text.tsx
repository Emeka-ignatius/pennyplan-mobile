import { memo } from "react";
import { Text as RNText, type TextProps as RNTextProps, type TextStyle } from "react-native";

import { FAMILY } from "@/theme/fonts";

/**
 * The DESIGN.md type scale as one component. Always use this instead of React Native's `Text`: it sets the Inter file
 * for the weight (Android picks fonts by family name), and tabular figures for amounts.
 *
 *   <Text variant="headline-md">Good morning, Ada</Text>
 *   <Text variant="amount-hero" className="text-pp-on-hero">{formatNaira(kobo)}</Text>
 *   <Text variant="body-sm" className="text-pp-ink-muted">9:40</Text>
 *
 * Colour comes from `className` (a `text-pp-*` token); the default is ink.
 */
export type TextVariant =
  | "display-lg"
  | "amount-hero"
  | "headline-lg"
  | "headline-md"
  | "title-md"
  | "amount-md"
  | "body-lg"
  | "body-md"
  | "body-sm"
  | "label-lg"
  | "label-md"
  | "label-sm"
  | "overline";

export type TextWeight = keyof typeof FAMILY;

// Literal class names so Tailwind finds them. Size, line height and letter spacing come from the tokens.
const VARIANT_CLASS: Record<TextVariant, string> = {
  "display-lg": "text-display-lg",
  "amount-hero": "text-amount-hero",
  "headline-lg": "text-headline-lg",
  "headline-md": "text-headline-md",
  "title-md": "text-title-md",
  "amount-md": "text-amount-md",
  "body-lg": "text-body-lg",
  "body-md": "text-body-md",
  "body-sm": "text-body-sm",
  "label-lg": "text-label-lg",
  "label-md": "text-label-md",
  "label-sm": "text-label-sm",
  overline: "text-overline uppercase",
};

/** DESIGN.md weight for each style. */
export const VARIANT_WEIGHT: Record<TextVariant, TextWeight> = {
  "display-lg": "extrabold",
  "amount-hero": "bold",
  "headline-lg": "bold",
  "headline-md": "bold",
  "title-md": "semibold",
  "amount-md": "semibold",
  "body-lg": "regular",
  "body-md": "regular",
  "body-sm": "regular",
  "label-lg": "semibold",
  "label-md": "semibold",
  "label-sm": "semibold",
  overline: "bold",
};

const WEIGHT_NUMBER: Record<TextWeight, TextStyle["fontWeight"]> = { regular: "400", semibold: "600", bold: "700", extrabold: "800" };

/** DESIGN.md: amounts always use tabular figures so columns of money line up. */
const TABULAR = new Set<TextVariant>(["amount-hero", "amount-md"]);

export interface TextProps extends RNTextProps {
  variant?: TextVariant;
  /** only when DESIGN.md asks for a heavier word inside a style (e.g. an entry title is body-md 600) */
  weight?: TextWeight;
  /** tabular figures for a number set in a non-amount style */
  tabular?: boolean;
  className?: string;
}

export const Text = memo(function Text({ variant = "body-md", weight, tabular, className, style, ...rest }: TextProps) {
  const w = weight ?? VARIANT_WEIGHT[variant];
  const tnum = tabular ?? TABULAR.has(variant);
  // Two colour classes would fight (the winner depends on stylesheet order), so ink is only the fallback.
  const colourClass = className && /(^|\s)text-pp-/.test(className) ? "" : "text-pp-ink";
  return (
    <RNText
      {...rest}
      className={`${VARIANT_CLASS[variant]} ${colourClass} ${className ?? ""}`}
      style={[{ fontFamily: FAMILY[w], fontWeight: WEIGHT_NUMBER[w] }, tnum ? { fontVariant: ["tabular-nums"] } : null, style]}
    />
  );
});
