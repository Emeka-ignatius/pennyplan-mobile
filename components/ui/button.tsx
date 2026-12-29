import { memo } from "react";
import { ActivityIndicator, Pressable, View, type PressableProps } from "react-native";

import { type TokenColour } from "@/theme/colors";
import { usePalette } from "@/theme/palette";

import type { LucideIcon } from "./icons";
import { STAGE_PRIMARY_BG, STAGE_PRIMARY_TEXT } from "./pending-decisions";
import { Text, type TextVariant } from "./text";

/**
 * DESIGN.md "Buttons". One orange primary per view; everything else is secondary (navy), tonal, ghost.
 *
 * - `destructive-ghost`: red words on a ghost button, for Delete inside a sheet (then the Undo toast). SPEC 13.1 item 11.
 * - `destructive`: filled red, ONLY in the delete-account dialog.
 * - `stage-primary` / `stage-secondary`: the dark first-run screens (SPEC 13.1 item 1; colours in pending-decisions.ts).
 *
 * Always at least 48 px tall. `busy` keeps the button's place, shows a spinner and the caller's busy words ("Saving…"),
 * and ignores presses until it ends. The words always come from the caller (lib/messages).
 */
export type ButtonVariant = "primary" | "secondary" | "tonal" | "ghost" | "destructive-ghost" | "destructive" | "stage-primary" | "stage-secondary";

interface Look {
  box: string;
  text: string;
  textVariant: TextVariant;
  spinner: TokenColour;
}

// Literal class strings so Tailwind finds them.
const LOOK: Record<ButtonVariant, Look> = {
  primary: { box: "h-control px-5 bg-pp-brand active:bg-pp-brand-pressed", text: "text-pp-on-brand", textVariant: "label-lg", spinner: "on-brand" },
  secondary: { box: "h-control px-5 bg-pp-navy active:bg-pp-hero", text: "text-pp-on-navy", textVariant: "label-lg", spinner: "on-navy" },
  tonal: { box: "h-touch px-4 bg-pp-brand-container active:bg-pp-sunken", text: "text-pp-on-brand-container", textVariant: "label-lg", spinner: "on-brand-container" },
  // ink, not navy: the same #0F172A in light, and readable in dark (navy turns Deep Blue there).
  ghost: { box: "h-touch px-3 bg-pp-surface active:bg-pp-sunken", text: "text-pp-ink", textVariant: "label-md", spinner: "ink" },
  "destructive-ghost": { box: "h-touch px-3 bg-pp-surface active:bg-pp-error-container", text: "text-pp-error", textVariant: "label-md", spinner: "error" },
  destructive: { box: "h-control px-5 bg-pp-error active:bg-pp-error", text: "text-pp-on-brand", textVariant: "label-lg", spinner: "on-brand" },
  "stage-primary": { box: `h-control px-5 ${STAGE_PRIMARY_BG} active:opacity-90`, text: STAGE_PRIMARY_TEXT, textVariant: "label-lg", spinner: "navy" },
  "stage-secondary": { box: "h-control px-5 bg-pp-hero border border-pp-ink-muted active:bg-pp-stage", text: "text-pp-on-hero", textVariant: "label-lg", spinner: "on-hero" },
};

export interface ButtonProps extends Omit<PressableProps, "children" | "style"> {
  label: string;
  variant?: ButtonVariant;
  /** shown while busy, e.g. "Saving…" (from lib/messages). Without it the label stays. */
  busyLabel?: string;
  busy?: boolean;
  disabled?: boolean;
  /** an optional leading icon (decorative; the label names the action) */
  icon?: LucideIcon;
  /** full width (the default inside sheets on a phone) or as wide as the words */
  fullWidth?: boolean;
  className?: string;
}

export const Button = memo(function Button({
  label,
  variant = "primary",
  busyLabel,
  busy = false,
  disabled = false,
  icon: Icon,
  fullWidth = true,
  className,
  accessibilityLabel,
  onPress,
  ...rest
}: ButtonProps) {
  const { colour } = usePalette();
  const look = LOOK[variant];
  const inactive = disabled || busy;
  const words = busy && busyLabel ? busyLabel : label;
  return (
    <Pressable
      {...rest}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? words}
      accessibilityState={{ disabled: inactive, busy }}
      disabled={inactive}
      onPress={inactive ? undefined : onPress}
      className={`min-h-touch flex-row items-center justify-center rounded-pp-md ${look.box} ${fullWidth ? "w-full" : "self-start"} ${disabled && !busy ? "opacity-40" : ""} ${className ?? ""}`}
    >
      <View className="flex-row items-center justify-center gap-2">
        {busy ? <ActivityIndicator size="small" color={colour(look.spinner)} testID="button-spinner" /> : Icon ? <Icon size={20} strokeWidth={1.75} color={colour(look.spinner)} /> : null}
        <Text variant={look.textVariant} className={look.text} numberOfLines={1}>
          {words}
        </Text>
      </View>
    </Pressable>
  );
});
