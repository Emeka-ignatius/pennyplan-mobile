import { DarkTheme, DefaultTheme, ThemeProvider } from "expo-router";
import { StatusBar } from "expo-status-bar";
import * as SystemUI from "expo-system-ui";
import { useEffect, useMemo, type ReactNode } from "react";

import { SystemNavigationBar } from "@/lib/theme/navigation-bar";
import { usePalette } from "@/theme/palette";

/**
 * The app-wide pieces of light and dark that classes can't reach: the navigator's own colours (the background a screen
 * slides over, so a dark phone never flashes white between screens), the window behind everything (keyboard, resizes),
 * the status bar's icons ("auto": dark icons on light, light icons on dark; the stage screens set "light" themselves),
 * and Android's navigation bar buttons the same way (lib/theme/navigation-bar.tsx: edge-to-edge, so the bar shows the
 * screen's own bottom colour; nothing happens on a build made before expo-navigation-bar was added).
 */
export function AppTheme({ children }: { children: ReactNode }) {
  const { scheme, colour } = usePalette();
  const navigation = useMemo(() => {
    const base = scheme === "dark" ? DarkTheme : DefaultTheme;
    return {
      ...base,
      dark: scheme === "dark",
      colors: { ...base.colors, background: colour("canvas"), card: colour("surface"), text: colour("ink"), border: colour("outline"), primary: colour("brand"), notification: colour("brand") },
    };
  }, [scheme, colour]);
  useEffect(() => {
    SystemUI.setBackgroundColorAsync(colour("canvas")).catch(() => undefined);
  }, [colour]);
  return (
    <ThemeProvider value={navigation}>
      <StatusBar style="auto" />
      <SystemNavigationBar buttons={scheme === "dark" ? "light" : "dark"} />
      {children}
    </ThemeProvider>
  );
}
