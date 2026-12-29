import { memo, type ComponentProps } from "react";
import { StyleSheet, View } from "react-native";
import Animated, { Easing, FadeInDown, FadeInUp, ZoomIn } from "react-native-reanimated";

import { BusinessTile, COST_VISUALS } from "@/components/business/business-visuals";
import { Sparkle, Store } from "@/components/ui/icons";
import { Text } from "@/components/ui/text";
import type { BusinessCategory } from "@/lib/business/business-fields";
import type { BusinessOnboardingCopy } from "@/lib/messages-native/business-onboarding-copy";
import { businessScreenCopy } from "@/lib/messages-native/business-screens-copy";
import type { Lang } from "@/lib/lang";
import { formatNaira } from "@/lib/money";
import { type TokenColour } from "@/theme/colors";
import { usePalette } from "@/theme/palette";

import type { Channel } from "./channels";

/**
 * B3-SettingUp's card that builds itself: the business's name drops in, then the places picked (the first three), four cost tiles
 * pop in, then "Profit today ₦0 so far" and the quick-capture bar slide up. The same motion rules as the personal card
 * (setting-up-parts.tsx: 300 ms at most, the artboard's start times). A picture of the business home being made: hidden from screen
 * readers (the checklist below says the same in words). Drawn on the stage, so its colours are the light ones (LightScope).
 */
const MS = 300;
const EASE = Easing.bezier(0.2, 0, 0, 1);
const AT = { name: 100, chips: [250, 420, 590], tiles: [1000, 1100, 1200, 1300], profit: 1650, bar: 2000 } as const;
type Entering = ComponentProps<typeof Animated.View>["entering"];
const drop = (at: number, calm: boolean): Entering => (calm ? undefined : FadeInDown.delay(at).duration(MS).easing(EASE));
const pop = (at: number, calm: boolean): Entering => (calm ? undefined : ZoomIn.delay(at).duration(MS).easing(EASE));
const rise = (at: number, calm: boolean): Entering => (calm ? undefined : FadeInUp.delay(at).duration(MS).easing(EASE));

const DOT: Record<Channel["group"], TokenColour> = { WALLET: "income", BANK: "info", OFF: "warning" };
const TILES: readonly BusinessCategory[] = ["STOCK", "PACKAGING", "TRANSPORT", "UTILITIES"];
/** Fixed size in style: a squeezed parent must never narrow the round badge. */
const BADGE = { width: 20, height: 20, flexShrink: 0 } as const;

export const BusinessBuildingCard = memo(function BusinessBuildingCard({ business, picked, words, lang, calm }: { business: string; picked: Channel[]; words: BusinessOnboardingCopy; lang: Lang; calm: boolean }) {
  const { colour, tint } = usePalette();
  const names = businessScreenCopy(lang).costNames;
  return (
    <View className="mx-3 mt-6" accessibilityElementsHidden importantForAccessibility="no-hide-descendants" testID="setting-up-card">
      <View className="gap-2.5 rounded-pp-xl bg-pp-canvas p-4">
        <Animated.View entering={drop(AT.name, calm)} style={styles.start}>
          <View className="h-7 flex-row items-center gap-1.5 rounded-full bg-pp-hero pl-1.5 pr-2.5">
            <View className="items-center justify-center rounded-full bg-pp-brand-on-dark" style={BADGE}>
              <Store size={13} strokeWidth={2.2} color={colour("hero")} />
            </View>
            <Text variant="label-md" weight="bold" className="text-pp-on-hero" numberOfLines={1} testID="setting-up-business">
              {business}
            </Text>
          </View>
        </Animated.View>
        {picked.length ? (
          <View className="flex-row flex-wrap gap-2">
            {picked.slice(0, 3).map((c, i) => (
              <Animated.View key={c.name} entering={drop(AT.chips[i], calm)}>
                <View className="h-[30px] flex-row items-center gap-1.5 rounded-pp-sm border border-pp-outline bg-pp-surface px-2.5">
                  <View className="h-2 w-2 rounded-full" style={{ backgroundColor: colour(DOT[c.group]) }} />
                  <Text variant="label-md" className="text-pp-ink" numberOfLines={1}>
                    {c.label}
                  </Text>
                </View>
              </Animated.View>
            ))}
          </View>
        ) : null}
        <View className="flex-row justify-between">
          {TILES.map((c, i) => (
            <Animated.View key={c} entering={pop(AT.tiles[i], calm)} style={styles.tile}>
              <View className="items-center gap-1">
                <BusinessTile visual={COST_VISUALS[c]} />
                <Text variant="label-sm" className="text-pp-ink-muted" numberOfLines={1}>
                  {names[c]}
                </Text>
              </View>
            </Animated.View>
          ))}
        </View>
        <Animated.View entering={rise(AT.profit, calm)}>
          <View className="flex-row items-center justify-between rounded-pp-lg bg-pp-hero px-3.5 py-3">
            <View className="flex-1 pr-2">
              <Text variant="overline" className="text-pp-on-hero">
                {words.settingUpProfit}
              </Text>
              <Text variant="body-sm" className="mt-0.5 text-pp-brand-on-dark">
                {words.settingUpSoFar(formatNaira(0))}
              </Text>
            </View>
            <View className="h-[26px] justify-center rounded-full px-2.5" style={{ backgroundColor: tint("on-hero", 0.12) }}>
              <Text variant="label-sm" className="text-pp-on-hero">
                {words.settingUpNoSales}
              </Text>
            </View>
          </View>
        </Animated.View>
        <Animated.View entering={rise(AT.bar, calm)}>
          <View className="h-10 flex-row items-center gap-2 rounded-pp-md border border-pp-outline bg-pp-surface px-3">
            <Sparkle size={16} strokeWidth={2} color={colour("brand")} fill={colour("brand")} />
            <Text variant="body-sm" className="text-pp-ink-subtle" numberOfLines={1}>
              {words.settingUpExample}
            </Text>
          </View>
        </Animated.View>
      </View>
    </View>
  );
});

const styles = StyleSheet.create({ tile: { flex: 1 }, start: { alignSelf: "flex-start" } });
