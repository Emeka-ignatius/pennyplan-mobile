/**
 * The widget's look as raw values. A home-screen widget is drawn by Android from a description (react-native-android-widget),
 * so NativeWind classes and the app's `colour()` can't reach it. Every value here is a DESIGN.md token copied from
 * `theme/tokens.js` under its token name; `theme.test.ts` fails if one drifts. Never add a colour here that tokens.js lacks.
 * Light and dark (P5-Widget-Dark): the widget follows the theme the phone reports when it is drawn. In dark the card stays
 * Deep Blue with white words, gains a 1 dp outline, and the buttons take the dark orange and container (tokens.js
 * `darkColors`). The launcher's own colours on the artboards (#151E2B, #263244) are the phone's, not ours.
 */
export const WIDGET_COLOURS = {
  /** the Safe-to-Spend Card's deep blue */
  hero: "#1A2B3D",
  "on-hero": "#FFFFFF",
  /** "Updated 9:40" on the hero (the artboard's #CBD5E1) */
  "outline-strong": "#CBD5E1",
  /** "₦9,600 left for the week" on the hero */
  "brand-on-dark": "#FDBA74",
  brand: "#C2410C",
  "on-brand": "#FFFFFF",
  "brand-container": "#FFEDD5",
  "on-brand-container": "#7C2D12",
} as const satisfies Record<string, `#${string}`>;

/** The dark widget: only what changes (P5-Widget-Dark), each equal to tokens.js `darkColors` under its name. */
export const WIDGET_COLOURS_DARK = {
  brand: "#FB923C",
  "on-brand": "#0F172A",
  "brand-container": "#7C2D12",
  "on-brand-container": "#FFEDD5",
  /** the card's 1 dp outline, dark only */
  outline: "#1E2A3D",
} as const satisfies Record<string, `#${string}`>;

export type WidgetColour = keyof typeof WIDGET_COLOURS;
export type WidgetScheme = "light" | "dark";
export const wc = (name: WidgetColour, scheme: WidgetScheme = "light"): `#${string}` =>
  (scheme === "dark" ? (WIDGET_COLOURS_DARK as Record<string, `#${string}`>)[name] : undefined) ?? WIDGET_COLOURS[name];

/** DESIGN.md radii (tokens.js `borderRadius`), in dp. */
export const WIDGET_RADII = { "pp-md": 12, "pp-xl": 24 } as const;

/**
 * DESIGN.md type (tokens.js `fontSize`): size and line height in sp, weight, letter spacing in em (Android's unit).
 * The widget uses the phone's own font: Inter can only reach a widget by copying its files into the app a second time
 * (the plugin's `fonts` option), about 300 KB a weight, which the 2 GB-phone budget doesn't allow for a label.
 */
export const WIDGET_TYPE = {
  overline: { fontSize: 12, lineHeight: 14, letterSpacing: 0.08, fontWeight: "700" },
  "amount-hero": { fontSize: 36, lineHeight: 40, letterSpacing: -0.02, fontWeight: "700" },
  "title-md": { fontSize: 18, lineHeight: 23, letterSpacing: 0, fontWeight: "600" },
  "body-sm": { fontSize: 14, lineHeight: 20, letterSpacing: 0, fontWeight: "400" },
  "label-sm": { fontSize: 12, lineHeight: 14, letterSpacing: 0.02, fontWeight: "600" },
  "label-lg": { fontSize: 16, lineHeight: 20, letterSpacing: 0, fontWeight: "600" },
} as const;

/** DESIGN.md spacing: the 48 dp touch target, and the card's 16 dp padding. */
export const WIDGET_SIZES = { touch: 48, gutter: 16 } as const;
