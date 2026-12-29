/**
 * NativeWind theme. Tokens come from `theme/tokens.js` only (which mirrors DESIGN.md in the web repo); never add a
 * raw value here. Colours sit under `pp-` exactly like the web, so `bg-pp-brand` means the same thing in both repos.
 *
 * Light and dark: every `pp-*` colour is a CSS variable (`--pp-canvas`, ...), set on `:root` from `tokens.colors` and,
 * under `prefers-color-scheme: dark`, from `tokens.darkColors`. So `bg-pp-surface` switches by itself when the theme
 * changes (NativeWind follows the phone, or Settings › Appearance through `colorScheme.set`), with no screen changed.
 */
const plugin = require("tailwindcss/plugin");
const tokens = require("./theme/tokens");
const { fontFamily } = require("./theme/fonts");
const { colourVariables, shadowVariables } = require("./theme/css-vars");

/** The Tailwind colour for a token: its variable (no opacity modifier: see theme/css-vars.js). */
const ppColours = Object.fromEntries(Object.keys(tokens.colors).map((name) => [name, `var(--pp-${name})`]));

/** @type {import('tailwindcss').Config} */
module.exports = {
  // Every folder that holds className strings. A new top-level folder with classes must be added here.
  content: ["./app/**/*.{js,jsx,ts,tsx}", "./components/**/*.{js,jsx,ts,tsx}", "./lib/**/*.{js,jsx,ts,tsx}"],
  presets: [require("nativewind/preset")],
  // The default ("media"): dark follows the colour scheme NativeWind sees, which `colorScheme.set` overrides.
  darkMode: "media",
  theme: {
    extend: {
      colors: { pp: ppColours },
      fontSize: tokens.fontSize,
      // One Inter file per weight (Android picks fonts by family name): font-inter, font-inter-semibold, -bold, -extrabold.
      fontFamily,
      borderRadius: tokens.borderRadius,
      spacing: tokens.spacing,
      // Shadows are variables too: DESIGN.md "dark mode has no shadows" (surfaces lift by colour and a 1px outline).
      boxShadow: Object.fromEntries(Object.keys(tokens.boxShadow).map((name) => [name, `var(--pp-shadow-${name.replace("pp-", "")})`])),
    },
  },
  plugins: [
    plugin(({ addBase }) => {
      addBase({
        ":root": { ...colourVariables(tokens.colors), ...shadowVariables(false) },
        "@media (prefers-color-scheme: dark)": { ":root": { ...colourVariables(tokens.darkColors), ...shadowVariables(true) } },
      });
    }),
  ],
};

