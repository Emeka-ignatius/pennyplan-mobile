import { onlineManager } from "@tanstack/react-query";
import { memo, useSyncExternalStore, type ReactNode } from "react";
import { Pressable, View } from "react-native";

import { Check, ChevronRight, Plus } from "@/components/ui/icons";
import { Text } from "@/components/ui/text";
import { usePalette } from "@/theme/palette";

/**
 * The pieces the dark setup screens share (P1-Onboard1 to 3): choice tiles, channel pills, the back button. Built on
 * the base Text and icons, with stage tokens only (DESIGN.md "Stage": Deep Blue surfaces on the stage, light orange for
 * what is chosen). Every press target is at least 48 px.
 */

/** The phone's network as TanStack Query sees it (a hint only; a save still finds out for sure). */
export function useOnline(): boolean {
  return useSyncExternalStore(
    (listener) => onlineManager.subscribe(listener),
    () => onlineManager.isOnline(),
    () => true,
  );
}

/** The light-orange tick on a chosen tile. */
function Tick({ size = 20 }: { size?: number }) {
  const { colour } = usePalette();
  return (
    <View className="items-center justify-center rounded-full bg-pp-brand-on-dark" style={{ width: size, height: size }} importantForAccessibility="no-hide-descendants">
      <Check size={size * 0.6} strokeWidth={3} color={colour("navy")} />
    </View>
  );
}

/**
 * A tile the person picks one of (a language, what they use PennyPlan for, how money comes in). Chosen: a 2 px light
 * orange edge and a tick in the corner. `title` and `hint` stack; `tall` is the 92 px use tile, `size="lg"` the 72 px
 * income row.
 */
export const ChoiceTile = memo(function ChoiceTile({
  title,
  hint,
  selected,
  onPress,
  size = "md",
  testID,
  role = "button",
}: {
  title: string;
  hint?: string;
  selected: boolean;
  onPress: () => void;
  size?: "md" | "tall" | "lg";
  testID?: string;
  role?: "button" | "radio";
}) {
  const box = size === "lg" ? "min-h-[72px] rounded-pp-lg px-3 justify-center" : size === "tall" ? "min-h-[92px] rounded-pp-md p-2.5 justify-start" : "min-h-[60px] rounded-pp-md px-2.5 justify-center";
  return (
    <Pressable
      onPress={onPress}
      testID={testID}
      accessibilityRole={role}
      accessibilityLabel={hint ? `${title}, ${hint}` : title}
      accessibilityState={role === "radio" ? { checked: selected } : { selected }}
      className={`relative w-full bg-pp-hero active:opacity-90 ${box} ${selected ? "border-2 border-pp-brand-on-dark" : "border border-pp-ink-muted"}`}
    >
      <Text variant={size === "lg" ? "label-lg" : "label-md"} weight="bold" className={selected && size === "tall" ? "pr-5 text-pp-brand-on-dark" : "pr-5 text-pp-on-hero"}>
        {title}
      </Text>
      {hint ? (
        <Text variant={size === "lg" ? "body-sm" : "label-sm"} weight="regular" className={`mt-0.5 ${selected && size === "md" ? "text-pp-brand-on-dark" : "text-pp-outline-strong"}`}>
          {hint}
        </Text>
      ) : null}
      {selected ? (
        <View className={`absolute ${size === "lg" ? "right-3 top-3" : "right-2 top-2"}`}>
          <Tick />
        </View>
      ) : null}
    </Pressable>
  );
});

/** A rounded place the person switches on and off (a wallet, a bank). Chosen: light orange with a tick. */
export const ChannelPill = memo(function ChannelPill({ label, selected, onPress, testID }: { label: string; selected: boolean; onPress: () => void; testID?: string }) {
  const { colour } = usePalette();
  return (
    <Pressable
      onPress={onPress}
      testID={testID}
      accessibilityRole="checkbox"
      accessibilityLabel={label}
      accessibilityState={{ checked: selected }}
      className={`h-touch flex-row items-center gap-1.5 rounded-full px-4 active:opacity-90 ${selected ? "bg-pp-brand-on-dark" : "border border-pp-ink-muted bg-pp-hero"}`}
    >
      {selected ? <Check size={18} strokeWidth={2.5} color={colour("navy")} /> : null}
      <Text variant="label-lg" className={selected ? "text-pp-navy" : "text-pp-on-hero"}>
        {label}
      </Text>
    </Pressable>
  );
});

/** "Add another" / "Show more places": a dashed pill that opens more. */
export function DashedPill({ label, onPress, testID, accessibilityLabel }: { label: string; onPress: () => void; testID?: string; accessibilityLabel?: string }) {
  const { colour } = usePalette();
  return (
    <Pressable
      onPress={onPress}
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      className="h-touch flex-row items-center gap-1.5 rounded-full border border-dashed border-pp-ink-muted px-4 active:opacity-90"
    >
      <Plus size={18} strokeWidth={2} color={colour("outline-strong")} />
      <Text variant="label-lg" className="text-pp-outline-strong">
        {label}
      </Text>
    </Pressable>
  );
}

/**
 * Back to the previous setup screen: a 48 px ring with a chevron pointing back. (`ChevronLeft` is not in
 * components/ui/icons.ts yet, so the approved right chevron is turned round; reported to the lead.)
 */
export function BackButton({ label, onPress }: { label: string; onPress: () => void }) {
  const { colour } = usePalette();
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={label} testID="setup-back" className="h-touch w-touch items-center justify-center rounded-full border border-pp-ink-muted active:opacity-80">
      <View style={{ transform: [{ rotate: "180deg" }] }}>
        <ChevronRight size={22} strokeWidth={1.75} color={colour("on-hero")} />
      </View>
    </Pressable>
  );
}

/** A setup screen's title (display style, as drawn) and the line under it. */
export function SetupTitle({ title, hint }: { title: string; hint?: string }) {
  return (
    <View>
      <Text variant="headline-lg" weight="extrabold" accessibilityRole="header" className="text-pp-on-hero">
        {title}
      </Text>
      {hint ? (
        <Text variant="body-md" className="mt-2.5 text-pp-outline-strong">
          {hint}
        </Text>
      ) : null}
    </View>
  );
}

/** A small heading inside a screen ("Which language feels most like you?"). */
export function SetupHeading({ children, hint }: { children: ReactNode; hint?: string }) {
  return (
    <View className="mt-4">
      <Text variant="title-md" className="text-pp-on-hero" accessibilityRole="header">
        {children}
      </Text>
      {hint ? (
        <Text variant="body-sm" className="mt-1 text-pp-outline-strong">
          {hint}
        </Text>
      ) : null}
    </View>
  );
}

/** "WALLETS": an overline over a group of pills. */
export function GroupLabel({ children }: { children: string }) {
  return (
    <Text variant="overline" className="mt-4 text-pp-outline-strong" accessibilityRole="header">
      {children}
    </Text>
  );
}

/** Still Deep Blue blocks while setup reads what the account holds (DESIGN.md: skeletons, never a full-page spinner). */
export function StageSkeleton({ label }: { label: string }) {
  return (
    <View accessible accessibilityRole="progressbar" accessibilityLabel={label} testID="setup-loading" className="gap-4">
      <View className="h-9 w-3/4 rounded-pp-sm bg-pp-hero" />
      <View className="h-control w-full rounded-pp-md bg-pp-hero" />
      <View className="h-touch w-full rounded-pp-md bg-pp-hero" />
      <View className="h-touch w-full rounded-pp-md bg-pp-hero" />
    </View>
  );
}

/** A quiet text button on the stage ("I'll do it later"): white words, 48 px tall, no box (as drawn). */
export function StageTextButton({ label, onPress, disabled = false, testID, accent = false }: { label: string; onPress: () => void; disabled?: boolean; testID?: string; accent?: boolean }) {
  return (
    <Pressable
      onPress={disabled ? undefined : onPress}
      disabled={disabled}
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      className={`h-touch items-center justify-center rounded-pp-md active:opacity-80 ${disabled ? "opacity-40" : ""}`}
    >
      <Text variant="label-lg" className={accent ? "text-pp-brand-on-dark" : "text-pp-on-hero"}>
        {label}
      </Text>
    </Pressable>
  );
}
