/**
 * PennyPlan design tokens for the app, light mode. The ONE place the app's colours, type, radii and spacing live.
 *
 * Source of truth: `../penny-plan/DESIGN.md` (front matter). The names follow the web's `tailwind.config.ts` (`pp-*`)
 * so a class reads the same on both: `bg-pp-brand`, `text-pp-ink`, `text-body-md`, `rounded-pp-md`, `h-touch`.
 * The values are the web's `app/globals.css` `:root` block, which mirrors DESIGN.md. `pnpm shared:check` fails if a
 * colour here drifts from the web. Never hard-code a hex value, size or radius in a screen; add a token here instead,
 * after proposing it in DESIGN.md.
 *
 * Dark mode is v1.1 (spec 4.3); its values are in DESIGN.md and the web's `.dark` block when it is needed.
 *
 * CommonJS on purpose: `tailwind.config.js` requires it at build time, and TypeScript code imports it as `@/theme/tokens`.
 */

/** Colours, by the web's token name (without the `--pp-` prefix). */
const colors = {
  canvas: "#F8FAFC",
  surface: "#FFFFFF",
  sunken: "#F1F5F9",
  ink: "#0F172A",
  "ink-muted": "#475569",
  "ink-subtle": "#64748B",
  outline: "#E2E8F0",
  "outline-strong": "#CBD5E1",
  navy: "#0F172A",
  "on-navy": "#FFFFFF",
  hero: "#1A2B3D",
  "on-hero": "#FFFFFF",
  stage: "#111C2E",
  brand: "#C2410C",
  "brand-hover": "#9A3412",
  "brand-pressed": "#7C2D12",
  "on-brand": "#FFFFFF",
  "brand-container": "#FFEDD5",
  "on-brand-container": "#7C2D12",
  "brand-on-dark": "#FDBA74",
  income: "#15803D",
  "income-container": "#DCFCE7",
  warning: "#B45309",
  "warning-container": "#FEF3C7",
  error: "#B91C1C",
  "error-container": "#FEE2E2",
  info: "#1D4ED8",
  "info-container": "#DBEAFE",
  scrim: "#0F172A99",
  "cat-food": "#C2410C",
  "cat-transport": "#1D4ED8",
  "cat-airtime": "#7C3AED",
  "cat-given": "#BE185D",
  "cat-bills": "#0F766E",
  "cat-ajo": "#B45309",
  "cat-shopping": "#4338CA",
  "cat-charges": "#475569",
};

/**
 * Type scale (DESIGN.md `typography`). Line heights are in px here (React Native has no unitless line height);
 * each is the DESIGN.md ratio times the size, rounded. Letter spacing is in px for the same reason (em times size).
 */
const fontSize = {
  "display-lg": ["40px", { lineHeight: "44px", letterSpacing: "-1.2px", fontWeight: "800" }],
  "amount-hero": ["36px", { lineHeight: "40px", letterSpacing: "-0.72px", fontWeight: "700" }],
  "headline-lg": ["28px", { lineHeight: "34px", letterSpacing: "-0.56px", fontWeight: "700" }],
  "headline-md": ["22px", { lineHeight: "28px", letterSpacing: "-0.22px", fontWeight: "700" }],
  "title-md": ["18px", { lineHeight: "23px", fontWeight: "600" }],
  "amount-md": ["17px", { lineHeight: "22px", fontWeight: "600" }],
  "body-lg": ["17px", { lineHeight: "26px", fontWeight: "400" }],
  "body-md": ["16px", { lineHeight: "24px", fontWeight: "400" }],
  "body-sm": ["14px", { lineHeight: "20px", fontWeight: "400" }],
  "label-lg": ["16px", { lineHeight: "20px", fontWeight: "600" }],
  "label-md": ["14px", { lineHeight: "18px", fontWeight: "600" }],
  "label-sm": ["12px", { lineHeight: "14px", letterSpacing: "0.24px", fontWeight: "600" }],
  overline: ["12px", { lineHeight: "14px", letterSpacing: "0.96px", fontWeight: "700" }],
};

/** Corner radii (DESIGN.md `rounded`), under the web's names. */
const borderRadius = {
  "pp-xs": "4px",
  "pp-sm": "8px",
  "pp-md": "12px",
  "pp-lg": "16px",
  "pp-xl": "24px",
  sheet: "28px",
  "sheet-lg": "40px",
};

/** Named sizes (DESIGN.md `spacing`). Tailwind's own 4 px scale covers the rest (DESIGN.md base is 4 px). */
const spacing = {
  touch: "48px",
  nav: "64px",
  gutter: "16px",
  // Component sizes from DESIGN.md `components` (front matter), so a class can name them: `h-control`, `w-fab`.
  control: "52px", // button-primary / secondary / destructive, input-field
  key: "56px", // amount-keypad-key
  fab: "60px", // fab-add
  chip: "36px", // chip
  row: "64px", // entry-row
  badge: "24px", // channel-badge
};

/** Elevation (DESIGN.md "Elevation & Depth"); React Native's new architecture draws box shadows. */
const boxShadow = {
  "pp-2": "0 2px 8px rgba(15,23,42,0.08)",
  "pp-3": "0 -8px 32px rgba(15,23,42,0.16)",
};

module.exports = { colors, fontSize, borderRadius, spacing, boxShadow };
