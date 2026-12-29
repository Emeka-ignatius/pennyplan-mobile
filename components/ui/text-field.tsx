import { forwardRef, useState, type ComponentRef } from "react";
import { TextInput, View, type TextInputProps } from "react-native";

import { usePalette } from "@/theme/palette";
import { FAMILY } from "@/theme/fonts";

import { Text } from "./text";

/**
 * DESIGN.md `input-field`: 52 px, white, 12 px radius, body-md, an outline that turns orange while focused. A problem
 * turns the box soft red (`input-field-error`) with the words under it. The person's text is never cleared on a problem.
 *
 * `tone="stage"` is the dark first-run look (Deep Blue field on the stage). All words come from the caller.
 */
export interface TextFieldProps extends Omit<TextInputProps, "style" | "placeholderTextColor"> {
  label: string;
  /** a quiet line under the box (e.g. "We'll email you a link") */
  helper?: string;
  /** what to fix, in plain words; replaces the helper while shown */
  problem?: string | null;
  tone?: "light" | "stage";
  className?: string;
}

const LOOK = {
  light: {
    label: "text-pp-ink",
    idle: "bg-pp-surface border border-pp-input-outline",
    focused: "bg-pp-surface border-2 border-pp-brand",
    problem: "bg-pp-error-container border border-pp-error",
    input: "ink" as const,
    placeholder: "ink-subtle" as const,
    helper: "text-pp-ink-subtle",
    problemText: "text-pp-error",
  },
  stage: {
    label: "text-pp-on-hero",
    idle: "bg-pp-hero border border-pp-ink-muted",
    focused: "bg-pp-hero border-2 border-pp-brand-on-dark",
    problem: "bg-pp-hero border-2 border-pp-brand-on-dark",
    input: "on-hero" as const,
    placeholder: "outline-strong" as const,
    helper: "text-pp-outline-strong",
    problemText: "text-pp-brand-on-dark",
  },
};

export const TextField = forwardRef<ComponentRef<typeof TextInput>, TextFieldProps>(function TextField(
  { label, helper, problem, tone = "light", className, onFocus, onBlur, ...rest },
  ref,
) {
  const { colour } = usePalette();
  const [focused, setFocused] = useState(false);
  const look = LOOK[tone];
  const state = problem ? look.problem : focused ? look.focused : look.idle;
  const note = problem || helper;
  return (
    <View className={className}>
      <Text variant="label-md" className={look.label}>
        {label}
      </Text>
      <View className={`mt-2 h-control justify-center rounded-pp-md px-3.5 ${state}`}>
        <TextInput
          ref={ref}
          {...rest}
          accessibilityLabel={rest.accessibilityLabel ?? label}
          accessibilityHint={problem ?? rest.accessibilityHint}
          placeholderTextColor={colour(look.placeholder)}
          onFocus={(e) => {
            setFocused(true);
            onFocus?.(e);
          }}
          onBlur={(e) => {
            setFocused(false);
            onBlur?.(e);
          }}
          className="text-body-md"
          style={{ fontFamily: FAMILY.regular, color: colour(look.input), padding: 0 }}
        />
      </View>
      {note ? (
        <Text variant="body-sm" className={`mt-1 ${problem ? look.problemText : look.helper}`} accessibilityLiveRegion={problem ? "polite" : "none"}>
          {note}
        </Text>
      ) : null}
    </View>
  );
});
