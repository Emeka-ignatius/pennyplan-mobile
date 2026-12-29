import { Pressable, View } from "react-native";

import { SunMoon } from "@/components/ui/icons";
import { ListRowIcon } from "@/components/ui/list-row";
import { Text } from "@/components/ui/text";
import type { Lang } from "@/lib/messages/messages";
import { settingsCopy } from "@/lib/messages/settings-copy";
import { useAppearance, type AppearanceChoice } from "@/lib/theme/appearance";
import type { PhoneKv } from "@/lib/widget/kv";

/**
 * Settings › Appearance (P5-Settings / P5-Settings-Dark, DESIGN.md "System · Light · Dark"): the same 40 px icon tile
 * and title as the other Settings rows (`SunMoon`, DESIGN.md's icon map), and the three-part switch under the title
 * (the artboard draws it to the right of the word with no icon; with the tile, the word and a 192 px switch no longer
 * fit a 360 px phone side by side). The switch is a sunken track, the chosen part navy. It changes the whole app at once and
 * is kept on this phone (lib/theme/appearance.ts). Inline, not a sheet: three short choices fit under the title. Each part is
 * 40 px inside the 4 px track, plus hitSlop, so the target is 48 px.
 */
/** The row's icon (DESIGN.md's icon map: Appearance `SunMoon`). */
export const APPEARANCE_ICON = SunMoon;

export function AppearanceRow({ lang, divided, kv }: { lang: Lang; divided?: boolean; kv?: PhoneKv }) {
  const t = settingsCopy(lang);
  const [choice, choose] = useAppearance(kv);
  const options: [AppearanceChoice, string][] = [
    ["system", t.themeSystem],
    ["light", t.themeLight],
    ["dark", t.themeDark],
  ];
  return (
    <View className={`gap-2 py-2 pl-3.5 pr-2.5 ${divided ? "border-t border-pp-outline" : ""}`} testID="settings-appearance">
      <View className="flex-row items-center gap-3">
        <ListRowIcon icon={APPEARANCE_ICON} />
        <Text variant="body-md" weight="semibold" className="min-w-0 flex-1 text-pp-ink" numberOfLines={2}>
          {t.appearanceTitle}
        </Text>
      </View>
      <View className="flex-row gap-3">
        <View className="w-10" />
        <View accessibilityRole="radiogroup" accessibilityLabel={t.appearanceTitle} className="flex-1 flex-row gap-0.5 rounded-pp-md bg-pp-sunken p-1">
          {options.map(([key, words]) => {
            const on = key === choice;
            return (
              <Pressable
                key={key}
                accessibilityRole="radio"
                accessibilityLabel={words}
                accessibilityState={{ checked: on }}
                hitSlop={{ top: 4, bottom: 4 }}
                onPress={() => choose(key)}
                className={`h-10 flex-1 items-center justify-center rounded-pp-sm ${on ? "border border-pp-selected-border bg-pp-navy" : "border border-transparent active:bg-pp-outline"}`}
                testID={`appearance-${key}`}
              >
                <Text variant="label-md" className={on ? "text-pp-on-navy" : "text-pp-ink-muted"} numberOfLines={1}>
                  {words}
                </Text>
              </Pressable>
            );
          })}
        </View>
      </View>
    </View>
  );
}
