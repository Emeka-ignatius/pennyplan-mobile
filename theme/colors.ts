/**
 * Token colours for the places a className can't reach: icon `color` props, the switch, and the 12% category tints.
 * Every value comes from `theme/tokens.js`; nothing here adds a colour.
 */
import { colors } from "./tokens";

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

/** The hex value of a token, e.g. `colour("ink")`. */
export function colour(name: TokenColour): string {
  const value = colors[name];
  if (!value) throw new Error(`Unknown colour token ${name}`);
  return value;
}

/** A token at a given opacity, as `rgba()`. DESIGN.md: category tiles are the category colour at 12%. */
export function tint(name: TokenColour, alpha: number): string {
  const hex = colour(name).replace("#", "");
  const r = parseInt(hex.slice(0, 2), 16);
  const g = parseInt(hex.slice(2, 4), 16);
  const b = parseInt(hex.slice(4, 6), 16);
  return `rgba(${r},${g},${b},${alpha})`;
}
