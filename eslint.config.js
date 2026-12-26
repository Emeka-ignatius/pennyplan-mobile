// https://docs.expo.dev/guides/using-eslint/
const { defineConfig } = require("eslint/config");
const expoConfig = require("eslint-config-expo/flat");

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
]);
