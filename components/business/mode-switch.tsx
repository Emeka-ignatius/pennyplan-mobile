import { memo } from "react";
import { Pressable, View } from "react-native";

import { Text } from "@/components/ui/text";
import type { Lang } from "@/lib/messages/messages";
import { businessWords } from "@/lib/messages-native/business-copy";

/**
 * Personal | Business (B1-BusinessHome header; the web's `ModeSwitch`): moves between Home and the Business home. Only someone
 * whose business is on sees it. The choice is simply the screen you are on; nothing is stored. Each half is a 48 px target.
 */
export const ModeSwitch = memo(function ModeSwitch({ current, onPersonal, onBusiness, lang = "EN" }: { current: "personal" | "business"; onPersonal: () => void; onBusiness: () => void; lang?: Lang }) {
  const b = businessWords(lang);
  const part = (key: "personal" | "business", label: string, onPress: () => void) => {
    const on = current === key;
    return (
      <Pressable
        key={key}
        accessibilityRole="tab"
        accessibilityLabel={label}
        accessibilityState={{ selected: on }}
        onPress={on ? undefined : onPress}
        className={`h-touch min-w-[84px] items-center justify-center rounded-pp-md px-3.5 ${on ? "border border-pp-selected-border bg-pp-hero dark:bg-pp-navy" : "border border-transparent active:bg-pp-outline"}`}
        testID={`mode-${key}`}
      >
        <Text variant="label-md" className={on ? "text-pp-on-hero" : "text-pp-ink-muted"} numberOfLines={1}>
          {label}
        </Text>
      </Pressable>
    );
  };
  return (
    <View accessibilityRole="tablist" accessibilityLabel={b.modeLabel} className="flex-row gap-0.5 rounded-pp-md bg-pp-sunken p-0.5" testID="mode-switch">
      {part("personal", b.modePersonal, onPersonal)}
      {part("business", b.modeBusiness, onBusiness)}
    </View>
  );
});
