import { memo, type ReactNode } from "react";
import { Pressable, View } from "react-native";

import { usePalette } from "@/theme/palette";

import { ChevronRight, type LucideIcon } from "./icons";
import { Switch } from "./switch";
import { Text } from "./text";

/**
 * A settings-style row (Settings artboard): an optional 40 px sunken icon tile, a title (body-md 600) with an optional
 * quiet line under it, and on the right either a chevron (it opens something) or a switch. At least 56 px tall.
 * Put rows in `<Card variant="list">`, with `divided` on every row but the first.
 */
interface BaseProps {
  title: string;
  subtitle?: string;
  icon?: LucideIcon;
  /** a custom leading element instead of the icon tile (e.g. the account avatar) */
  leading?: ReactNode;
  divided?: boolean;
  /** red words for a destructive row ("Delete account") */
  destructive?: boolean;
  testID?: string;
}

export type ListRowProps =
  | (BaseProps & { kind?: "link"; onPress: () => void; value?: never; onValueChange?: never })
  | (BaseProps & { kind: "switch"; value: boolean; onValueChange: (next: boolean) => void; onPress?: never; disabled?: boolean });

/** The 40 px sunken icon tile at the start of a row; also for a row ListRow can't draw (Settings › Appearance). */
export function ListRowIcon({ icon: Icon, destructive }: { icon: LucideIcon; destructive?: boolean }) {
  const { colour } = usePalette();
  return (
    <View className="h-10 w-10 items-center justify-center rounded-pp-md bg-pp-sunken">
      <Icon size={22} strokeWidth={1.75} color={colour(destructive ? "error" : "ink-muted")} />
    </View>
  );
}

function Body({ title, subtitle, icon, leading, destructive }: BaseProps) {
  return (
    <>
      {leading ?? (icon ? <ListRowIcon icon={icon} destructive={destructive} /> : null)}
      <View className="min-w-0 flex-1">
        <Text variant="body-md" weight="semibold" className={destructive ? "text-pp-error" : "text-pp-ink"} numberOfLines={2}>
          {title}
        </Text>
        {subtitle ? (
          <Text variant="body-sm" className="text-pp-ink-muted" numberOfLines={1}>
            {subtitle}
          </Text>
        ) : null}
      </View>
    </>
  );
}

const ROW = "min-h-14 flex-row items-center gap-3 py-2 pl-3.5 pr-2.5";

export const ListRow = memo(function ListRow(props: ListRowProps) {
  const { colour } = usePalette();
  const divider = props.divided ? "border-t border-pp-outline" : "";
  if (props.kind === "switch") {
    return (
      <View className={`${ROW} ${divider}`} testID={props.testID}>
        <Body {...props} />
        <Switch value={props.value} onValueChange={props.onValueChange} accessibilityLabel={props.title} disabled={props.disabled} />
      </View>
    );
  }
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={props.subtitle ? `${props.title}, ${props.subtitle}` : props.title}
      onPress={props.onPress}
      className={`${ROW} ${divider} active:bg-pp-sunken`}
      testID={props.testID}
    >
      <Body {...props} />
      <ChevronRight size={20} strokeWidth={1.75} color={colour("ink-subtle")} />
    </Pressable>
  );
});
