import { memo, useEffect, type ComponentProps, type ReactNode } from "react";
import { StyleSheet, View, type ViewStyle } from "react-native";
import Animated, { cancelAnimation, Easing, FadeInDown, FadeInUp, useAnimatedStyle, useSharedValue, withRepeat, withTiming, ZoomIn } from "react-native-reanimated";

import { CategoryTile } from "@/components/pp/category-tile";
import { Check, Plus, Sparkle } from "@/components/ui/icons";
import { Text } from "@/components/ui/text";
import type { OnboardingText } from "@/lib/messages-native/onboarding-copy";
import { type TokenColour } from "@/theme/colors";
import { usePalette } from "@/theme/palette";

import type { Channel } from "./channels";
import { PennyMascot } from "./penny-mascot";
import type { StepState } from "./setting-up";

/**
 * The pieces of P1-SettingUp. Motion follows DESIGN.md "Motion" (300 ms at most for any one thing, transform and opacity
 * only, the standard easing); the artboard's longer 450 ms build-ups are shortened to fit (DESIGN.md wins). Each piece
 * keeps the artboard's start time, so the card still builds itself in order. With the phone's animations off (`calm`)
 * nothing moves: each piece is simply there (Reanimated also skips entering animations then).
 */
const MS = 300;
const EASE = Easing.bezier(0.2, 0, 0, 1);

/** The artboard's start times, in ms after the screen opens. */
const AT = { chips: [250, 420, 590], tiles: [1000, 1100, 1200, 1300], safe: 1650, ask: 2000, mascot: 2400 } as const;

type Entering = ComponentProps<typeof Animated.View>["entering"];

const drop = (at: number, calm: boolean): Entering => (calm ? undefined : FadeInDown.delay(at).duration(MS).easing(EASE));
const pop = (at: number, calm: boolean): Entering => (calm ? undefined : ZoomIn.delay(at).duration(MS).easing(EASE));
const rise = (at: number, calm: boolean): Entering => (calm ? undefined : FadeInUp.delay(at).duration(MS).easing(EASE));
export { rise };

/**
 * An animated wrapper with no classes of its own (NativeWind styles plain Views; Reanimated owns this one's transform), so
 * the look sits on the View inside.
 */
export function Enter({ entering, style, children }: { entering: Entering; style?: ViewStyle; children: ReactNode }) {
  return (
    <Animated.View entering={entering} style={style}>
      {children}
    </Animated.View>
  );
}

/** The dot by each place: wallets green, banks orange, the rest amber (as drawn). */
const DOT: Record<Channel["group"], TokenColour> = { WALLET: "income", BANK: "brand", OFF: "warning" };

const TILES = [
  { id: "cat_food", key: "food" },
  { id: "cat_transport", key: "transport" },
  { id: "cat_airtime_data", key: "airtime" },
  { id: "cat_utilities", key: "bills" },
] as const;

/**
 * The light card that builds itself: the places picked drop in (the first three), four category tiles pop in, then the
 * Safe-to-Spend card and the Penny bar slide up, and Penny pops in at the corner. A picture of the Home being made:
 * hidden from screen readers (the checklist below says the same in words).
 */
export const BuildingCard = memo(function BuildingCard({ copy, picked, calm }: { copy: OnboardingText; picked: Channel[]; calm: boolean }) {
  const { colour } = usePalette();
  const chips = picked.slice(0, 3);
  return (
    <View className="relative mx-3 mt-6" accessibilityElementsHidden importantForAccessibility="no-hide-descendants" testID="setting-up-card">
      <View className="gap-3 rounded-pp-xl bg-pp-canvas p-4">
        <Text variant="overline" className="text-pp-ink-muted">
          {copy.settingUpWhere}
        </Text>
        <View className="min-h-[30px] flex-row flex-wrap gap-2">
          {chips.length ? (
            chips.map((c, i) => (
              <Enter key={c.name} entering={drop(AT.chips[i], calm)}>
                <View className="h-[30px] flex-row items-center gap-1.5 rounded-pp-sm border border-pp-outline bg-pp-surface px-2.5">
                  <View className="h-2 w-2 rounded-full" style={{ backgroundColor: colour(DOT[c.group]) }} />
                  <Text variant="label-md" className="text-pp-ink" numberOfLines={1}>
                    {c.label}
                  </Text>
                </View>
              </Enter>
            ))
          ) : (
            <Enter entering={drop(AT.chips[0], calm)}>
              <View className="h-[30px] w-12 items-center justify-center rounded-pp-sm border border-dashed border-pp-outline-strong">
                <Plus size={16} strokeWidth={2} color={colour("ink-subtle")} />
              </View>
            </Enter>
          )}
        </View>
        <View className="flex-row justify-between">
          {TILES.map((t, i) => (
            <Enter key={t.id} entering={pop(AT.tiles[i], calm)} style={styles.tile}>
              <View className="items-center gap-1">
                <CategoryTile categoryId={t.id} type="EXPENSE" />
                <Text variant="label-sm" className="text-pp-ink-muted" numberOfLines={1}>
                  {copy.settingUpCategoryNames[t.key]}
                </Text>
              </View>
            </Enter>
          ))}
        </View>
        <Enter entering={rise(AT.safe, calm)}>
          <View className="flex-row items-center justify-between rounded-pp-lg bg-pp-hero px-3.5 py-3">
            <View className="flex-1 pr-2">
              <Text variant="overline" className="text-pp-on-hero">
                {copy.settingUpSafe}
              </Text>
              <Text variant="body-sm" className="mt-0.5 text-pp-brand-on-dark">
                {copy.settingUpLimit}
              </Text>
            </View>
            <View className="h-9 w-9 rounded-full border-4 border-pp-ink-muted" style={{ borderTopColor: colour("brand-on-dark") }} />
          </View>
        </Enter>
        <Enter entering={rise(AT.ask, calm)}>
          <View className="h-10 flex-row items-center gap-2 rounded-pp-md border border-pp-outline bg-pp-surface px-3">
            <Sparkle size={16} strokeWidth={2} color={colour("brand")} fill={colour("brand")} />
            <Text variant="body-sm" className="text-pp-ink-subtle" numberOfLines={1}>
              {copy.settingUpAsk}
            </Text>
          </View>
        </Enter>
      </View>
      <View className="absolute -bottom-9 -right-4">
        <Enter entering={pop(AT.mascot, calm)}>
          <PennyMascot width={64} />
        </Enter>
      </View>
    </View>
  );
});

/** A ring that turns while its step works. Still when the step waits, stopped, or animations are off. */
function Spinner({ spinning, calm }: { spinning: boolean; calm: boolean }) {
  const { colour } = usePalette();
  const turn = useSharedValue(0);
  useEffect(() => {
    if (spinning && !calm) turn.value = withRepeat(withTiming(360, { duration: 800, easing: Easing.linear }), -1, false);
    else {
      cancelAnimation(turn);
      turn.value = 0;
    }
    return () => cancelAnimation(turn);
  }, [spinning, calm, turn]);
  const style = useAnimatedStyle(() => ({ transform: [{ rotate: `${turn.value}deg` }] }));
  return (
    <Animated.View style={[StyleSheet.absoluteFill, style]} testID={spinning ? "setting-up-spinner" : undefined}>
      <View className="absolute inset-[3px] rounded-full border-[3px] border-pp-ink-muted" style={spinning ? { borderTopColor: colour("brand-on-dark") } : null} />
    </Animated.View>
  );
}

/**
 * One checklist row: a ring that turns while the step works, then a light-orange tick that pops in. `shown` is what the
 * row shows now (a finished step can wait for its moment to tick). The row reads "Building your Home, in progress".
 */
export const ChecklistRow = memo(function ChecklistRow({ label, shown, stateWords, calm, testID }: { label: string; shown: StepState; stateWords: string; calm: boolean; testID: string }) {
  const { colour } = usePalette();
  return (
    <View className="min-h-touch flex-row items-center gap-3" accessible accessibilityLabel={`${label}, ${stateWords}`} testID={testID} accessibilityState={{ busy: shown === "working" }}>
      <View className="h-7 w-7">
        {shown === "done" ? (
          <Enter entering={pop(0, calm)}>
            <View className="h-7 w-7 items-center justify-center rounded-full bg-pp-brand-on-dark" testID={`${testID}-tick`}>
              <Check size={16} strokeWidth={3} color={colour("navy")} />
            </View>
          </Enter>
        ) : (
          <Spinner spinning={shown === "working"} calm={calm} />
        )}
      </View>
      <Text variant="body-md" className={`flex-1 ${shown === "waiting" || shown === "stopped" ? "text-pp-outline-strong" : "text-pp-on-hero"}`}>
        {label}
      </Text>
    </View>
  );
});

const styles = StyleSheet.create({ tile: { flex: 1 } });
