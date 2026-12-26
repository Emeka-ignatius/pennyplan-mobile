/**
 * NativeWind theme. Tokens come from `theme/tokens.js` only (which mirrors DESIGN.md in the web repo); never add a
 * raw value here. Colours sit under `pp-` exactly like the web, so `bg-pp-brand` means the same thing in both repos.
 */
const tokens = require("./theme/tokens");
const { fontFamily } = require("./theme/fonts");

/** @type {import('tailwindcss').Config} */
module.exports = {
  // Every folder that holds className strings. A new top-level folder with classes must be added here.
  content: ["./app/**/*.{js,jsx,ts,tsx}", "./components/**/*.{js,jsx,ts,tsx}", "./lib/**/*.{js,jsx,ts,tsx}"],
  presets: [require("nativewind/preset")],
  theme: {
    extend: {
      colors: { pp: tokens.colors },
      fontSize: tokens.fontSize,
      // One Inter file per weight (Android picks fonts by family name): font-inter, font-inter-semibold, -bold, -extrabold.
      fontFamily,
      borderRadius: tokens.borderRadius,
      spacing: tokens.spacing,
      boxShadow: tokens.boxShadow,
    },
  },
  plugins: [],
};
