/**
 * PennyPlan design tokens for the app, light and dark. The ONE place the app's colours, type, radii and spacing live.
 *
 * Source of truth: `../penny-plan/DESIGN.md` (front matter). The names follow the web's `tailwind.config.ts` (`pp-*`)
 * so a class reads the same on both: `bg-pp-brand`, `text-pp-ink`, `text-body-md`, `rounded-pp-md`, `h-touch`.
 * The values are the web's `app/globals.css` `:root` block, which mirrors DESIGN.md. `pnpm shared:check` fails if a
 * colour here drifts from the web. Never hard-code a hex value, size or radius in a screen; add a token here instead,
 * after proposing it in DESIGN.md.
 *
 * Dark mode: `darkColors` holds the dark value of every token the web's `app/globals.css` `.dark` block sets (DESIGN.md
 * "Dark mode", confirmed from the designer's dark artboards); the rest keep their `colors` value. `pnpm shared:check`
 * fails if one drifts. Screens never read these directly: classes switch through CSS variables (tailwind.config.js) and
 * JS code asks `usePalette()` (theme/palette.ts).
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
  handle: "#CBD5E1", // the grab handle on sheets
  "input-outline": "#CBD5E1", // text box borders (owner, 29 Dec: its own token so dark can lift it); light = outline-strong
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
 * Dark values, by token name. Only tokens that change; every other token keeps its `colors` value in dark.
 * From the web's `.dark` block (DESIGN.md "Dark mode" plus the web's "derived" proposals), then the artboard-only ones.
 */
const darkColors = {
  canvas: "#0B1220",
  surface: "#111C2E",
  sunken: "#070D18",
  ink: "#F1F5F9",
  "ink-muted": "#94A3B8",
  "ink-subtle": "#94A3B8",
  outline: "#1E2A3D",
  "outline-strong": "#1E2A3D",
  handle: "#334155",
  "input-outline": "#64748B", // owner decision 29 Dec: 3.59:1 on surface (the drawn #1E2A3D was 1.18:1)
  navy: "#1A2B3D", // navy chips and buttons lift to the hero blue; a selected one adds a 1px ink-muted border
  "on-navy": "#F1F5F9",
  hero: "#1A2B3D", // unchanged; the hero card gains a 1px outline in dark
  "on-hero": "#F1F5F9",
  brand: "#FB923C",
  "brand-hover": "#FDBA74",
  "brand-pressed": "#FB923C",
  "on-brand": "#0F172A",
  "brand-container": "#7C2D12",
  "on-brand-container": "#FFEDD5",
  income: "#4ADE80",
  "income-container": "#052E16",
  warning: "#FBBF24",
  "warning-container": "#422006",
  error: "#F87171",
  "error-container": "#450A0A",
  info: "#60A5FA",
  "info-container": "#172554",
  scrim: "#00000099",
  "cat-food": "#FB923C",
  "cat-transport": "#60A5FA",
  "cat-airtime": "#A78BFA",
  "cat-given": "#F472B6",
  "cat-bills": "#2DD4BF",
  "cat-ajo": "#FBBF24",
  "cat-shopping": "#818CF8",
  "cat-charges": "#94A3B8",
};


/**
 * Tokens the owner decided on 29 Dec that the web's globals.css does not have yet (a web agent is adding them, the name
 * may change). `pnpm shared:check` notes these instead of failing; remove a name here once the web has it.
 */
const PENDING_WEB = ["input-outline"];

/**
 * Bar charts (Insights, business home's week): the bars that are not highlighted. DESIGN.md: navy at 30%; in dark
 * #F1F5F9 (ink) at 35% (owner decision 29 Dec, up from the drawn 25%).
 */
const chartBar = { light: { token: "navy", alpha: 0.3 }, dark: { token: "ink", alpha: 0.35 } };

/**
 * DESIGN.md: category tiles are the category colour at 12%; in dark 18% of the lighter dark category colour (the web's
 * `--pp-cat-tile-mix`), so the tint reads on #111C2E.
 */
const tileAlpha = { light: 0.12, dark: 0.18 };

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

module.exports = { colors, darkColors, PENDING_WEB, chartBar, tileAlpha, fontSize, borderRadius, spacing, boxShadow };
