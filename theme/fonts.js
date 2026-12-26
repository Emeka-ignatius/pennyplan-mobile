/**
 * Inter, the one family (DESIGN.md "Typography"), subset to Latin plus the Naira sign (scripts/subset-fonts.sh).
 *
 * Android picks a font FILE by family name; it does not choose a weight inside a family the way the web does. So each
 * weight is its own family, and `tailwind.config.js` exposes them as `font-inter`, `font-inter-semibold`,
 * `font-inter-bold` and `font-inter-extrabold`. Components get the right one through `<Text variant>` (components/ui/text.tsx).
 *
 * CommonJS so `tailwind.config.js` can require the family names; the app imports `FONT_FILES` from here too.
 */
const FAMILY = {
  regular: "Inter_400Regular",
  semibold: "Inter_600SemiBold",
  bold: "Inter_700Bold",
  extrabold: "Inter_800ExtraBold",
};

/** Tailwind `fontFamily` entries (class names `font-inter...`). */
const fontFamily = {
  inter: [FAMILY.regular],
  "inter-semibold": [FAMILY.semibold],
  "inter-bold": [FAMILY.bold],
  "inter-extrabold": [FAMILY.extrabold],
};

module.exports = { FAMILY, fontFamily };
