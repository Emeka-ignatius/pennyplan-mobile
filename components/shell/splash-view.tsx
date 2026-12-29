import { StatusBar } from "expo-status-bar";
import { useEffect, type ReactNode } from "react";
import { Pressable, StyleSheet, useWindowDimensions, View } from "react-native";
import Animated, { cancelAnimation, type SharedValue, useAnimatedStyle, useSharedValue, withTiming } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { SystemNavigationBar } from "@/lib/theme/navigation-bar";
import { LightScope } from "@/theme/scope";
import { SplashBackdrop } from "@/components/shell/splash-backdrop";
import { ShieldCheck } from "@/components/ui/icons";
import { Text } from "@/components/ui/text";
import { firstRunCopy } from "@/lib/messages/first-run-copy";
import { signInCopy } from "@/lib/messages/sign-in-copy";
import { authCopyEnglish } from "@/lib/messages-native/auth-copy";
import { splashCopyEnglish, type SplashChip } from "@/lib/messages-native/splash-copy";
import { INTRO_TOTAL_MS } from "@/lib/shell/intro";
import { type TokenColour } from "@/theme/colors";
import { paletteFor } from "@/theme/palette";

/** Drawn the same on light and dark phones (DESIGN.md: the first-run stage), so its colours are always the light ones. */
const STAGE = paletteFor("light");

/**
 * The artboard's easing, cubic-bezier(0.2, 0, 0, 1) (DESIGN.md "Motion"), applied within each keyframe step like CSS
 * does. For these control points x(s) = 0.6(1-s)²s + s³ and y(s) = 3s² - 2s³; x is solved by bisection (cheap, exact
 * enough for a frame).
 */
function ease(x: number): number {
  "worklet";
  let lo = 0;
  let hi = 1;
  let s = x;
  for (let i = 0; i < 12; i++) {
    s = (lo + hi) / 2;
    const xs = 0.6 * (1 - s) * (1 - s) * s + s * s * s;
    if (xs < x) lo = s;
    else hi = s;
  }
  return 3 * s * s - 2 * s * s * s;
}
/** The intro's clock runs at a steady pace; each part eases on its own. */
function linear(x: number): number {
  "worklet";
  return x;
}

/** Progress (0..1) of a step that starts at `delay` ms and lasts `duration` ms, at clock time `t`. */
function local(t: number, delay: number, duration: number): number {
  "worklet";
  return Math.min(1, Math.max(0, (t - delay) / duration));
}
/** Eased progress of `p` between keyframes `a` and `b`. */
function seg(p: number, a: number, b: number): number {
  "worklet";
  return ease(Math.min(1, Math.max(0, (p - a) / (b - a))));
}

/** Logo: 92 px square, three 43 px brand coins and the white dot (P1-Splash). */
const MARK = 92;
const COIN = 43;
/** The logo's centre as a share of the screen height (artboard: 300 of 800). */
const MARK_AT = 0.375;

/**
 * The six chips (artboard positions, relative to the logo's centre at 300 px): where each starts, how far it drifts
 * toward the logo, and when. Channel chips carry their channel's dot colour.
 */
const CHIPS: readonly { side: "left" | "right"; x: number; dy0: number; dx: number; dy: number; dur: number; delay: number; dot?: TokenColour }[] = [
  { side: "left", x: 22, dy0: -150, dx: 118, dy: 130, dur: 1000, delay: 0, dot: "income" },
  { side: "right", x: 20, dy0: -172, dx: -110, dy: 150, dur: 1050, delay: 50 },
  { side: "left", x: 30, dy0: 110, dx: 110, dy: -100, dur: 1000, delay: 120, dot: "warning" },
  { side: "right", x: 26, dy0: 130, dx: -104, dy: -120, dur: 1050, delay: 80 },
  { side: "left", x: 40, dy0: -30, dx: 102, dy: 18, dur: 950, delay: 180, dot: "info" },
  { side: "right", x: 34, dy0: -16, dx: -96, dy: 4, dur: 950, delay: 150 },
];

export interface SplashViewProps {
  /** play the intro (P1-Splash animation); otherwise the final frame is drawn at once */
  play?: boolean;
  /** a tap while the intro plays: it jumps to the final frame and the app may move on */
  onSkip?: () => void;
}

/**
 * P1-Splash: the brand moment while the app reads who is signed in. On a cold start from the launcher it plays a short
 * intro (≈1.9 s, never blocking: a tap skips it): two faint rings, six money chips drifting into the logo, the coins
 * popping in, two ripples, then the wordmark, tagline and trust line rising. Without `play` (reduced motion, a later
 * visit, `/incoming`) it draws the final frame. Rules for when it plays: lib/shell/intro.ts.
 */
export function SplashView({ play = false, onSkip }: SplashViewProps) {
  const { colour } = STAGE;
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const markY = Math.round(height * MARK_AT);
  const clock = useSharedValue(play ? 0 : INTRO_TOTAL_MS);

  useEffect(() => {
    if (!play) return;
    clock.set(withTiming(INTRO_TOTAL_MS, { duration: INTRO_TOTAL_MS, easing: linear }));
    return () => cancelAnimation(clock);
  }, [play, clock]);

  const skip = () => {
    cancelAnimation(clock);
    clock.set(INTRO_TOTAL_MS);
    onSkip?.();
  };

  const content = (
    <>
      <StatusBar style="light" />
      <SystemNavigationBar buttons="light" />
      <SplashBackdrop width={width} height={height} markY={markY} clock={clock} total={INTRO_TOTAL_MS} />
      <View style={StyleSheet.absoluteFill} importantForAccessibility="no-hide-descendants" accessible={false} pointerEvents="none">
        <Ring clock={clock} size={300} markY={markY} width={width} duration={900} faint={0.6} />
        <Ring clock={clock} size={440} markY={markY} width={width} duration={1100} faint={0.4} />
        {CHIPS.map((c, i) => (
          <MoneyChip key={i} clock={clock} chip={splashCopyEnglish.chips[i]} spec={c} top={markY + c.dy0 - 17} />
        ))}
        <View style={{ position: "absolute", left: width / 2 - MARK / 2, top: markY - MARK / 2, width: MARK, height: MARK }}>
          <Ripple clock={clock} delay={1150} duration={900} thick />
          <Ripple clock={clock} delay={1350} duration={1100} />
          <View className="flex-row flex-wrap gap-1.5" style={{ width: MARK }}>
            <Pop clock={clock} delay={700} duration={500} size={COIN} kind="coin" />
            <Pop clock={clock} delay={820} duration={500} size={COIN} kind="coin" />
            <Pop clock={clock} delay={940} duration={500} size={COIN} kind="coin" />
            <View style={{ width: COIN, height: COIN, alignItems: "center", justifyContent: "center" }}>
              <Pop clock={clock} delay={1100} duration={450} size={24} kind="dot" />
            </View>
          </View>
        </View>
        <Rise clock={clock} delay={1250} style={{ top: markY + 80 }}>
          <Text variant="display-lg" weight="regular" className="text-center text-pp-on-hero">
            penny
            <Text variant="display-lg" weight="extrabold" className="text-pp-brand-on-dark">
              plan
            </Text>
          </Text>
        </Rise>
        <Rise clock={clock} delay={1450} style={{ top: markY + 146, paddingHorizontal: 50 }}>
          <Text variant="body-md" className="text-center text-pp-outline-strong">
            {firstRunCopy.tagline}
          </Text>
        </Rise>
        <Rise clock={clock} delay={1650} style={{ bottom: 44 + insets.bottom, paddingHorizontal: 24 }}>
          <View className="flex-row items-center justify-center gap-2">
            <ShieldCheck size={18} strokeWidth={1.75} color={colour("outline-strong")} />
            <Text variant="body-sm" className="text-pp-outline-strong">
              {signInCopy.trust}
            </Text>
          </View>
        </Rise>
      </View>
    </>
  );

  // One element for screen readers: "Loading", a progress bar. While the intro plays, a tap anywhere skips it.
  return (
    <LightScope style={{ flex: 1 }}>
      {play ? (
        <Pressable
          className="flex-1 bg-pp-hero"
          onPress={skip}
          accessibilityRole="progressbar"
          accessibilityLabel={authCopyEnglish.loading}
          accessibilityHint={splashCopyEnglish.skipHint}
          testID="splash"
        >
          {content}
        </Pressable>
      ) : (
        <View className="flex-1 bg-pp-hero" accessible accessibilityRole="progressbar" accessibilityLabel={authCopyEnglish.loading} testID="splash">
          {content}
        </View>
      )}
    </LightScope>
  );
}

type Clock = SharedValue<number>;

function Ring({ clock, size, markY, width, duration, faint }: { clock: Clock; size: number; markY: number; width: number; duration: number; faint: number }) {
  const style = useAnimatedStyle(() => {
    const p = seg(local(clock.value, 0, duration), 0, 1);
    return { opacity: p * faint, transform: [{ scale: 0.8 + 0.2 * p }] };
  });
  return (
    <Animated.View style={[{ position: "absolute", left: width / 2 - size / 2, top: markY - size / 2, width: size, height: size }, style]}>
      <View className="flex-1 rounded-full border border-pp-ink-muted" />
    </Animated.View>
  );
}

function MoneyChip({ clock, chip, spec, top }: { clock: Clock; chip: SplashChip; spec: (typeof CHIPS)[number]; top: number }) {
  const { colour } = STAGE;
  const { dx, dy, dur, delay } = spec;
  const style = useAnimatedStyle(() => {
    const p = local(clock.value, delay, dur);
    if (p < 0.22) {
      const s = seg(p, 0, 0.22);
      return { opacity: s, transform: [{ translateX: 0 }, { translateY: 0 }, { scale: 0.92 + 0.08 * s }] };
    }
    const u = seg(p, 0.22, 1);
    const fade = p < 0.62 ? 1 : 1 - seg(p, 0.62, 1);
    return { opacity: fade, transform: [{ translateX: dx * u }, { translateY: dy * u }, { scale: 1 - 0.65 * u }] };
  });
  const amount = chip.kind === "amount";
  return (
    <Animated.View style={[{ position: "absolute", top, [spec.side]: spec.x }, style]}>
      <View className={`h-[34px] flex-row items-center gap-1.5 rounded-full px-3.5 ${amount ? "bg-pp-brand-container" : "bg-pp-surface"}`}>
        {spec.dot ? <View className="h-2 w-2 rounded-full" style={{ backgroundColor: colour(spec.dot) }} /> : null}
        <Text variant="label-md" weight={amount ? "bold" : "semibold"} tabular={amount} className={amount ? "text-pp-on-brand-container" : "text-pp-ink"}>
          {chip.label}
        </Text>
      </View>
    </Animated.View>
  );
}

function Pop({ clock, delay, duration, size, kind }: { clock: Clock; delay: number; duration: number; size: number; kind: "coin" | "dot" }) {
  const style = useAnimatedStyle(() => {
    const p = local(clock.value, delay, duration);
    let scale: number;
    let opacity: number;
    if (kind === "coin") {
      opacity = seg(p, 0, 0.6);
      scale = p < 0.6 ? 1.18 * seg(p, 0, 0.6) : p < 0.8 ? 1.18 - 0.24 * seg(p, 0.6, 0.8) : 0.94 + 0.06 * seg(p, 0.8, 1);
    } else {
      opacity = seg(p, 0, 0.7);
      scale = p < 0.7 ? 1.35 * seg(p, 0, 0.7) : 1.35 - 0.35 * seg(p, 0.7, 1);
    }
    return { opacity, transform: [{ scale }] };
  });
  return (
    <Animated.View style={[{ width: size, height: size }, style]}>
      <View className={`flex-1 rounded-full ${kind === "coin" ? "bg-pp-brand" : "bg-pp-on-hero"}`} />
    </Animated.View>
  );
}

function Ripple({ clock, delay, duration, thick = false }: { clock: Clock; delay: number; duration: number; thick?: boolean }) {
  const style = useAnimatedStyle(() => {
    const t = clock.value;
    if (t < delay) return { opacity: 0, transform: [{ scale: 0.55 }] };
    const p = seg(local(t, delay, duration), 0, 1);
    return { opacity: 0.55 * (1 - p), transform: [{ scale: 0.55 + 1.75 * p }] };
  });
  return (
    <Animated.View style={[StyleSheet.absoluteFill, style]}>
      <View className={`flex-1 rounded-full border-pp-brand-on-dark ${thick ? "border-[3px]" : "border-2"}`} />
    </Animated.View>
  );
}

function Rise({ clock, delay, style: place, children }: { clock: Clock; delay: number; style: object; children: ReactNode }) {
  const style = useAnimatedStyle(() => {
    const p = seg(local(clock.value, delay, 600), 0, 1);
    return { opacity: p, transform: [{ translateY: 18 * (1 - p) }] };
  });
  return <Animated.View style={[{ position: "absolute", left: 0, right: 0 }, place, style]}>{children}</Animated.View>;
}
