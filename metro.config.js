const { getDefaultConfig } = require("expo/metro-config");
const { withNativeWind } = require("nativewind/metro");

const config = getDefaultConfig(__dirname);

// inlineRem 16 (NativeWind's default is 14) so Tailwind's 4 px scale means the same px as on the web and in DESIGN.md:
// `p-4` is 16 px, `h-12` is 48 px. Without it every spacing class would be 12.5% smaller than designed.
module.exports = withNativeWind(config, { input: "./global.css", inlineRem: 16 });
