import { Image, type ImageSourcePropType, StyleSheet, View } from "react-native";
import Animated, { type SharedValue, useAnimatedStyle } from "react-native-reanimated";
import Svg, { Circle, Defs, Pattern, RadialGradient, Rect, Stop } from "react-native-svg";

import { paletteFor } from "@/theme/palette";

/** Drawn the same on light and dark phones (DESIGN.md: the first-run stage), so its colours are always the light ones. */
const STAGE = paletteFor("light");

/** How far the faint coin pattern drifts up during the intro (once, never looping: DESIGN.md "Motion"). */
const PATTERN_DRIFT = 24;
/** Spacing of the faint coin pattern. */
const PATTERN_CELL = 28;

export interface SplashBackdropProps {
  width: number;
  height: number;
  /** where the logo sits (the warm glow is centred on it) */
  markY: number;
  /** the intro's clock in ms (0 → `total`); omitted or at `total` draws the final frame */
  clock?: SharedValue<number>;
  total: number;
  /**
   * Optional picture behind everything (e.g. a photo the owner supplies later). It is covered by a Deep Blue wash so the
   * white words keep their contrast. Keep it small (DESIGN.md: no hero photos; a bundled WebP under ~60 KB).
   */
  image?: ImageSourcePropType;
}

/**
 * The splash background: Deep Blue (DESIGN.md "the splash screen", the same colour as the native splash, so the
 * hand-over never flashes), deepened to Stage at the edges, a warm brand glow behind the logo, a cool glow low on the
 * left, and a faint pattern of tiny coins that drifts up once while the intro plays. All vector (react-native-svg), no
 * network, no bitmap: nothing added to the install size. Decorative only (hidden from screen readers).
 */
export function SplashBackdrop({ width, height, markY, clock, total, image }: SplashBackdropProps) {
  const { colour, tint } = STAGE;
  const glow = useAnimatedStyle(() => {
    const t = clock ? clock.value : total;
    return { opacity: Math.min(1, t / 600) };
  });
  const drift = useAnimatedStyle(() => {
    const t = clock ? clock.value : total;
    return { transform: [{ translateY: -PATTERN_DRIFT * Math.min(1, t / total) }], opacity: Math.min(1, t / 400) };
  });
  const r = Math.max(width, height);

  return (
    <View style={StyleSheet.absoluteFill} className="bg-pp-hero" pointerEvents="none" importantForAccessibility="no-hide-descendants" accessible={false}>
      {image ? (
        <>
          <Image source={image} resizeMode="cover" style={StyleSheet.absoluteFill} />
          <View style={[StyleSheet.absoluteFill, { backgroundColor: tint("hero", 0.82) }]} />
        </>
      ) : null}
      <Animated.View style={[StyleSheet.absoluteFill, glow]}>
        <Svg width={width} height={height}>
          <Defs>
            <RadialGradient id="edge" cx={width / 2} cy={markY} r={r * 0.8} gradientUnits="userSpaceOnUse">
              <Stop offset="0.45" stopColor={colour("stage")} stopOpacity={0} />
              <Stop offset="1" stopColor={colour("stage")} stopOpacity={0.95} />
            </RadialGradient>
            <RadialGradient id="cool" cx={width * 0.05} cy={height * 0.92} r={width * 0.95} gradientUnits="userSpaceOnUse">
              <Stop offset="0" stopColor={colour("info")} stopOpacity={0.22} />
              <Stop offset="1" stopColor={colour("info")} stopOpacity={0} />
            </RadialGradient>
            <RadialGradient id="warm" cx={width / 2} cy={markY} r={width * 0.72} gradientUnits="userSpaceOnUse">
              <Stop offset="0" stopColor={colour("brand")} stopOpacity={0.34} />
              <Stop offset="0.55" stopColor={colour("brand")} stopOpacity={0.08} />
              <Stop offset="1" stopColor={colour("brand")} stopOpacity={0} />
            </RadialGradient>
          </Defs>
          <Rect x={0} y={0} width={width} height={height} fill="url(#edge)" />
          <Rect x={0} y={0} width={width} height={height} fill="url(#cool)" />
          <Rect x={0} y={0} width={width} height={height} fill="url(#warm)" />
        </Svg>
      </Animated.View>
      <Animated.View style={[StyleSheet.absoluteFill, drift]}>
        <Svg width={width} height={height + PATTERN_DRIFT}>
          <Defs>
            <Pattern id="coins" x={0} y={0} width={PATTERN_CELL} height={PATTERN_CELL} patternUnits="userSpaceOnUse">
              <Circle cx={PATTERN_CELL / 2} cy={PATTERN_CELL / 2} r={1.5} fill={colour("on-hero")} fillOpacity={0.07} />
            </Pattern>
          </Defs>
          <Rect x={0} y={0} width={width} height={height + PATTERN_DRIFT} fill="url(#coins)" />
        </Svg>
      </Animated.View>
    </View>
  );
}
