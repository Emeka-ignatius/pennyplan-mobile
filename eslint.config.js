// https://docs.expo.dev/guides/using-eslint/
const { defineConfig } = require("eslint/config");
const expoConfig = require("eslint-config-expo/flat");

/** Screens and components take JS colours from usePalette() (theme/palette.ts), which follows light and dark. */
const THEME_COLOURS = {
  name: "@/theme/colors",
  importNames: ["colour", "tint"],
  message: "Use usePalette() from @/theme/palette: it gives the colour in the theme on screen (light or dark).",
};

module.exports = defineConfig([
  expoConfig,
  {
    ignores: ["dist/*", ".expo/*", "android/*", "ios/*", "lib/api/schema.d.ts", "coverage/*"],
  },
  {
    // Same relaxations as the web repo's eslint.config.mjs, so copied files lint the same in both repos.
    rules: {
      "@typescript-eslint/no-unused-vars": "off",
      "@typescript-eslint/no-empty-object-type": "off",
      "@typescript-eslint/no-unused-expressions": "off",
      "@typescript-eslint/no-explicit-any": "off",
      "react/no-unescaped-entities": "off",
      "prefer-const": "off",
    },
  },
  {
    // Files copied from the web repo (shared-manifest.json) are never edited here, so style-only rules that the web
    // repo does not run are switched off for them.
    files: ["lib/money.ts", "lib/debts/**", "lib/business/**", "lib/messages/**", "lib/i18n/**", "lib/tour/**"],
    rules: { "@typescript-eslint/array-type": "off" },
  },
  {
    // Design system (DESIGN.md): colours, font sizes and radii come from theme/tokens.js only. A hex colour, or a raw
    // fontSize / borderRadius / lineHeight number, in a screen or component fails lint. Text and TextInput come from
    // components/ui (Inter for the weight, tabular amounts), never straight from react-native.
    files: ["app/**/*.{ts,tsx}", "components/**/*.{ts,tsx}"],
    rules: {
      "no-restricted-syntax": [
        "error",
        { selector: "Literal[value=/#[0-9a-fA-F]{3,8}\\b/]", message: "No hex colours in components: use a pp-* token (theme/tokens.js)." },
        { selector: "TemplateElement[value.raw=/#[0-9a-fA-F]{3,8}\\b/]", message: "No hex colours in components: use a pp-* token (theme/tokens.js)." },
        { selector: "Property[key.name=/^(fontSize|borderRadius|lineHeight|letterSpacing)$/][value.type='Literal']", message: "No raw type sizes or radii: use a text-* / rounded-* token class." },
      ],
    },
  },
  {
    files: ["app/**/*.{ts,tsx}", "components/pp/**/*.{ts,tsx}"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          paths: [
            { name: "react-native", importNames: ["Text"], message: "Use <Text variant> from @/components/ui/text (Inter and the DESIGN.md type scale)." },
            { name: "react-native", importNames: ["TextInput"], message: "Use <TextField> from @/components/ui/text-field." },
            THEME_COLOURS,
          ],
        },
      ],
    },
  },
  {
    // Light and dark: a colour worked out in JS must follow the theme on screen, so components ask usePalette().
    files: ["components/**/*.{ts,tsx}"],
    ignores: ["components/pp/**"],
    rules: { "no-restricted-imports": ["error", { paths: [THEME_COLOURS] }] },
  },
]);
