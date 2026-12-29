import { useColorScheme } from "nativewind";
import { useContext } from "react";

import { SchemeOverride } from "./scope";
import { colour as colourIn, tint as tintIn, type Scheme, type TokenColour } from "./colors";
import { chartBar, tileAlpha } from "./tokens";

/** What `usePalette()` gives a component: token colours in the theme on screen. */
export interface Palette {
  scheme: Scheme;
  /** The hex value of a token in the theme on screen, for an icon `color`, SVG `fill`, a switch or a chart bar. */
  colour: (name: TokenColour) => string;
  /** A token at an opacity, as `rgba()`, in the theme on screen. */
  tint: (name: TokenColour, alpha: number) => string;
  /** How strongly a category tile is tinted (DESIGN.md 12%; the dark artboards 18%). */
  tileAlpha: number;
  /** A bar chart's bars that are not highlighted (DESIGN.md charts; tokens.js `chartBar`). */
  otherBar: string;
}

const palettes: Record<Scheme, Palette> = {
  light: { scheme: "light", colour: (n) => colourIn(n, "light"), tint: (n, a) => tintIn(n, a, "light"), tileAlpha: tileAlpha.light, otherBar: tintIn(chartBar.light.token as TokenColour, chartBar.light.alpha, "light") },
  dark: { scheme: "dark", colour: (n) => colourIn(n, "dark"), tint: (n, a) => tintIn(n, a, "dark"), tileAlpha: tileAlpha.dark, otherBar: tintIn(chartBar.dark.token as TokenColour, chartBar.dark.alpha, "dark") },
};

/**
 * Token colours for the places a className can't reach, in the theme on screen (light or dark: the phone's setting, or
 * Settings › Appearance), or the light one inside a `LightScope` (the first-run screens). A component that calls it
 * draws again when the theme changes, and only then: the palette for each theme is built once, so props stay equal.
 */
export function usePalette(): Palette {
  const { colorScheme } = useColorScheme();
  const pinned = useContext(SchemeOverride);
  return palettes[pinned ?? (colorScheme === "dark" ? "dark" : "light")];
}

/** The palette for a theme outside React (the widget, tests). */
export function paletteFor(scheme: Scheme): Palette {
  return palettes[scheme];
}
