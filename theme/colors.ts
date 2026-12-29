/**
 * Token colours for the places a className can't reach: icon `color` props, the switch, SVG, and the category tints.
 * Every value comes from `theme/tokens.js`; nothing here adds a colour.
 *
 * Screens and components never call these directly (lint bans it): they use `usePalette()` from `theme/palette.ts`,
 * which passes the theme on screen and re-draws them when it changes. These pure functions are for that hook, the
 * widget (drawn outside React's tree) and tests.
 */
import { colors, darkColors } from "./tokens";

/** The two themes. */
export type Scheme = "light" | "dark";

export type TokenColour = keyof typeof TOKEN_NAMES;

// The names the app may ask for (kept in step with tokens.js by `theme/colors.test.ts`).
const TOKEN_NAMES = {
  canvas: 1,
  surface: 1,
  sunken: 1,
  ink: 1,
  "ink-muted": 1,
  "ink-subtle": 1,
  outline: 1,
  "outline-strong": 1,
  handle: 1,
  "input-border": 1,
  "selected-border": 1,
  "chart-bar": 1,
  navy: 1,
  "on-navy": 1,
  hero: 1,
  "on-hero": 1,
  stage: 1,
  brand: 1,
  "brand-hover": 1,
  "brand-pressed": 1,
  "on-brand": 1,
  "brand-container": 1,
  "on-brand-container": 1,
  "brand-on-dark": 1,
  income: 1,
  "income-container": 1,
  warning: 1,
  "warning-container": 1,
  error: 1,
  "error-container": 1,
  info: 1,
  "info-container": 1,
  scrim: 1,
  "cat-food": 1,
  "cat-transport": 1,
  "cat-airtime": 1,
  "cat-given": 1,
  "cat-bills": 1,
  "cat-ajo": 1,
  "cat-shopping": 1,
  "cat-charges": 1,
} as const;

export const TOKEN_COLOUR_NAMES = Object.keys(TOKEN_NAMES) as TokenColour[];

/** The hex value of a token in a theme, e.g. `colour("ink", "dark")`. Light when no theme is given. */
export function colour(name: TokenColour, scheme: Scheme = "light"): string {
  const value = (scheme === "dark" ? darkColors[name] : undefined) ?? colors[name];
  if (!value) throw new Error(`Unknown colour token ${name}`);
  return value;
}

/** A token at a given opacity, as `rgba()`. DESIGN.md: category tiles are the category colour at 12% (18% in dark). */
export function tint(name: TokenColour, alpha: number, scheme: Scheme = "light"): string {
  const hex = colour(name, scheme).replace("#", "");
  const r = parseInt(hex.slice(0, 2), 16);
  const g = parseInt(hex.slice(2, 4), 16);
  const b = parseInt(hex.slice(4, 6), 16);
  return `rgba(${r},${g},${b},${alpha})`;
}
