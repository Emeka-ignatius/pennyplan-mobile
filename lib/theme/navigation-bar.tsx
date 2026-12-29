import { requireOptionalNativeModule } from "expo";
import { Platform } from "react-native";

/**
 * Android's navigation bar (the back · home · recents buttons, or the gesture line) in the theme on screen.
 *
 * What SDK 58 allows (docs: versions/v58.0.0/sdk/navigation-bar, develop/user-interface/system-bars):
 * - The app is edge-to-edge, so the bar has no background colour of its own any more: the app draws behind it, and
 *   `expo-navigation-bar` 58 has no colour setting at all (only the buttons' style, and hiding it). Its "background" is
 *   whatever the screen draws at the bottom: the bottom nav's `surface` (it pads itself by the bottom inset) on the tabs,
 *   `canvas` elsewhere, the stage colour on the first-run screens. Both follow the theme by themselves.
 * - So the one thing to set is the buttons: dark buttons on light, light buttons on dark (the package's `style`, which
 *   names the buttons' colour: "light" = light buttons). The docs say this only shows with three-button navigation and
 *   with the plugin's `enforceContrast: false` (app.json); with contrast enforced Android lays its own see-through scrim
 *   over the bar instead. The gesture line picks its own colour.
 *
 * Needs a new build: a development build made before `expo-navigation-bar` was added has no `ExpoNavigationBar` native
 * module, and the package throws as soon as it is imported. So it is only loaded after `requireOptionalNativeModule`
 * finds the native side; without it (an old build, iOS, web, tests) this draws nothing and the rest of the theme applies.
 */
export type NavigationBarButtons = "light" | "dark";

type NavigationBarPackage = typeof import("expo-navigation-bar");

let loaded: NavigationBarPackage | null | undefined;

/** The `expo-navigation-bar` package, or null when this build can't use it (no native module, not Android). */
export function navigationBarPackage(): NavigationBarPackage | null {
  if (loaded !== undefined) return loaded;
  loaded = null;
  if (Platform.OS !== "android") return loaded;
  try {
    if (requireOptionalNativeModule("ExpoNavigationBar")) {
      // eslint-disable-next-line @typescript-eslint/no-require-imports -- loaded only once the native module is known to exist
      loaded = require("expo-navigation-bar") as NavigationBarPackage;
    }
  } catch {
    loaded = null;
  }
  return loaded;
}

/** Tests only: look for the native module again. */
export function forgetNavigationBarForTests() {
  loaded = undefined;
}

/**
 * The navigation bar's buttons while this is mounted (the last one mounted wins, like `<StatusBar>`): `AppTheme` sets
 * them for the theme, and the stage screens and the splash ask for light buttons on their dark backdrop.
 */
export function SystemNavigationBar({ buttons }: { buttons: NavigationBarButtons }) {
  const bar = navigationBarPackage();
  if (!bar) return null;
  return <bar.NavigationBar style={buttons} />;
}
