import { DarkTheme, DefaultTheme, ThemeProvider } from "expo-router";
import { StatusBar } from "expo-status-bar";
import * as SystemUI from "expo-system-ui";
import { useEffect, useMemo, type ReactNode } from "react";

import { usePalette } from "@/theme/palette";

/**
 * The app-wide pieces of light and dark that classes can't reach: the navigator's own colours (the background a screen
 * slides over, so a dark phone never flashes white between screens), the window behind everything (keyboard, resizes),
 * and the status bar's icons ("auto": dark icons on light, light icons on dark; the stage screens set "light" themselves).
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
      {children}
    </ThemeProvider>
  );
}
