import { vars } from "nativewind";
import { createContext, type ReactNode } from "react";
import { View, type ViewProps } from "react-native";

import type { Scheme } from "./colors";
import { colourVariables } from "./css-vars";
import { colors } from "./tokens";

/** A part of the screen drawn in one theme whatever the app's theme is (read by `usePalette()`). */
export const SchemeOverride = createContext<Scheme | null>(null);

// Built once: every --pp-* colour at its light value (shadows are left alone, so they still drop in dark).
const LIGHT_VARIABLES = vars(colourVariables(colors));

/**
 * Draws its children with the light tokens in both themes. For the first-run "stage" screens (sign-in, setup, the
 * splash), which DESIGN.md draws the same on light and dark phones: their light words (`outline-strong`, `on-hero`) and
 * orange buttons must not take the dark values. `pp-*` classes inside read these variables, and `usePalette()` inside
 * gives light colours. Shadows still follow the theme (none in dark, as DESIGN.md says for Deep Blue cards).
 */
export function LightScope({ style, children, ...rest }: ViewProps & { className?: string; children?: ReactNode }) {
  return (
    <SchemeOverride.Provider value="light">
      <View {...rest} style={[LIGHT_VARIABLES, style]}>
        {children}
      </View>
    </SchemeOverride.Provider>
  );
}
