/**
 * The `--pp-*` CSS variables NativeWind switches between light and dark (tailwind.config.js), and the light set again
 * for `LightScope` (theme/scope.tsx). CommonJS so the Tailwind config can require it. Values come from tokens.js only.
 */
const tokens = require("./tokens");

/**
 * A token's CSS value: the hex itself. Deliberately not "r g b" channels with Tailwind's `<alpha-value>`: that makes
 * every colour class also SET a variable (`--tw-bg-opacity`), and NativeWind remounts a component whose classes start
 * setting a variable after its first draw (the crash segmented.tsx describes). So no `/10` opacity modifiers on `pp-*`
 * colours: use `usePalette().tint()` instead.
 */
function cssValue(hex) {
  return hex;
}

/** `{ "--pp-canvas": "248 250 252", ... }` for a set of token colours. */
const colourVariables = (set) => Object.fromEntries(Object.entries(set).map(([name, hex]) => [`--pp-${name}`, cssValue(hex)]));

/** `--pp-shadow-2`, `--pp-shadow-3`: the DESIGN.md shadow in light, none in dark ("0 0 #0000": React Native has no `none`). */
const shadowVariables = (dark) =>
  Object.fromEntries(Object.entries(tokens.boxShadow).map(([name, value]) => [`--pp-shadow-${name.replace("pp-", "")}`, dark ? "0 0 #0000" : value]));

module.exports = { cssValue, colourVariables, shadowVariables };
