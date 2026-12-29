import { DateTimePickerAndroid } from "@react-native-community/datetimepicker";
import { memo, useCallback, useEffect, useRef } from "react";
import { Pressable, View } from "react-native";

import { usePalette } from "@/theme/palette";

import { Button } from "./button";
import { CHIP_SLOP_Y } from "./chip";
import { CalendarDays, type LucideIcon } from "./icons";
import { Text } from "./text";
import { clampDay, clockInRange, clockOf, dateOfClock, dateOfDay, dayKey, isClock, isDay, todayKey } from "./date-time";

/**
 * Date and time fields: a row (or a chip) that shows the chosen value and opens **Android's own** date or time dialog
 * (`@react-native-community/datetimepicker`, owner-approved). Nothing animates; the dialog is the phone's.
 *
 * - Values are plain: a day is "YYYY-MM-DD" on this phone's calendar, a time is "HH:MM" (see `date-time.ts`). The field never
 *   formats them: the caller passes `valueLabel` in the words of its screen ("15 Jan", "7:30 pm"), so every word stays in
 *   `lib/messages` / `lib/messages-native`.
 * - `min` / `max` limit the days the dialog offers (and a day outside them is brought back inside). Android's time dialog
 *   cannot limit times, so a time outside them is not saved: `onOutOfRange` is called instead, to say why.
 * - `clear` adds a small text button next to the value ("Clear", "Use 8pm").
 * - At least 48 px to press (the chip look keeps the 36 px chip and grows its touch area, like `Chip`). Screen readers hear
 *   the label as the name and what is chosen as the value.
 */

type Mode = "date" | "time";

interface DialogRequest<T extends string> {
  value: T | null;
  min?: string | null;
  max?: string | null;
  /** the dialog's title, when the phone shows one */
  title?: string;
  onPick: (value: T) => void;
  onOutOfRange?: (value: T) => void;
}

/**
 * Opens the Android dialog once at a time (a second tap while it is up does nothing) and closes it if the screen goes
 * away first, so nothing is left open behind a closed sheet.
 */
export function useDateDialog() {
  const open = useRef<Mode | null>(null);

  useEffect(
    () => () => {
      if (open.current) void DateTimePickerAndroid.dismiss(open.current);
      open.current = null;
    },
    [],
  );

  const pickDay = useCallback((req: DialogRequest<string>) => {
    if (open.current) return;
    const value = req.value && isDay(req.value) ? req.value : clampDay(todayKey(), req.min, req.max);
    const minimumDate = req.min && isDay(req.min) ? dateOfDay(req.min) : undefined;
    const maximumDate = req.max && isDay(req.max) ? dateOfDay(req.max) : undefined;
    // the whole of the first and last day can be picked
    minimumDate?.setHours(0, 0, 0, 0);
    maximumDate?.setHours(23, 59, 59, 999);
    open.current = "date";
    DateTimePickerAndroid.open({
      mode: "date",
      value: dateOfDay(value),
      minimumDate,
      maximumDate,
      title: req.title,
      onValueChange: (_event, date) => {
        open.current = null;
        req.onPick(clampDay(dayKey(date), req.min, req.max));
      },
      onDismiss: () => {
        open.current = null;
      },
      onError: () => {
        open.current = null;
      },
    });
  }, []);

  const pickClock = useCallback((req: DialogRequest<string>) => {
    if (open.current) return;
    const value = req.value && isClock(req.value) ? req.value : (req.min ?? "12:00");
    open.current = "time";
    DateTimePickerAndroid.open({
      mode: "time",
      value: dateOfClock(value),
      title: req.title,
      onValueChange: (_event, date) => {
        open.current = null;
        const time = clockOf(date);
        if (clockInRange(time, req.min, req.max)) req.onPick(time);
        else req.onOutOfRange?.(time);
      },
      onDismiss: () => {
        open.current = null;
      },
      onError: () => {
        open.current = null;
      },
    });
  }, []);

  return { pickDay, pickClock };
}

interface FieldProps {
  /** what is being chosen ("Due date", "Remind me at"): the row's words and the screen reader's name */
  label: string;
  /** the chosen value in the screen's words ("15 Jan", "7:30 pm"); null shows `placeholder` */
  valueLabel: string | null;
  /** shown when nothing is chosen ("Pick a date") */
  placeholder?: string;
  /** an optional text button beside the value, e.g. "Clear" or "Use 8pm" */
  clear?: { label: string; onPress: () => void };
  /** "row" (a settings-style row with the value on the right) or "chip" (one chip among presets) */
  look?: "row" | "chip";
  /** chip look: drawn as picked (navy) */
  selected?: boolean;
  icon?: LucideIcon;
  divided?: boolean;
  disabled?: boolean;
  testID?: string;
}

export interface DateFieldProps extends FieldProps {
  /** "YYYY-MM-DD", or null when no day is chosen */
  value: string | null;
  onChange: (day: string) => void;
  /** the first and last day that can be picked, "YYYY-MM-DD" */
  min?: string | null;
  max?: string | null;
}

export interface TimeFieldProps extends FieldProps {
  /** "HH:MM", 24-hour, or null when no time is chosen */
  value: string | null;
  onChange: (time: string) => void;
  /** "HH:MM": a time outside is not saved, `onOutOfRange` is called */
  min?: string | null;
  max?: string | null;
  onOutOfRange?: (time: string) => void;
}

const SLOP = { top: CHIP_SLOP_Y, bottom: CHIP_SLOP_Y, left: 4, right: 4 };

function FieldBody({ label, valueLabel, placeholder, clear, look = "row", selected = false, icon: Icon, divided = false, disabled = false, testID, onOpen }: FieldProps & { onOpen: () => void }) {
  const { colour } = usePalette();
  const shown = valueLabel ?? placeholder ?? "";
  if (look === "chip") {
    return (
      <Pressable
        onPress={onOpen}
        disabled={disabled}
        hitSlop={SLOP}
        accessibilityRole="button"
        accessibilityLabel={label}
        accessibilityValue={{ text: shown }}
        accessibilityState={{ selected, disabled }}
        className={`h-chip flex-row items-center gap-1.5 rounded-full px-3 ${selected ? "border border-pp-selected-border bg-pp-navy" : "border border-transparent bg-pp-sunken active:bg-pp-outline dark:border-pp-outline"} ${disabled ? "opacity-40" : ""}`}
        testID={testID}
      >
        <CalendarDays size={16} strokeWidth={1.75} color={colour(selected ? "on-navy" : "ink")} />
        <Text variant="label-md" tabular className={selected ? "text-pp-on-navy" : "text-pp-ink"} numberOfLines={1}>
          {shown}
        </Text>
      </Pressable>
    );
  }
  return (
    <View className={`min-h-14 flex-row items-center gap-3 py-1 pl-3.5 pr-2 ${divided ? "border-t border-pp-outline" : ""}`}>
      {Icon ? <Icon size={22} strokeWidth={1.75} color={colour("ink-muted")} /> : null}
      <Text variant="body-md" className="flex-1 text-pp-ink">
        {label}
      </Text>
      {clear && valueLabel !== null ? <Button variant="ghost" fullWidth={false} label={clear.label} disabled={disabled} onPress={clear.onPress} testID={testID ? `${testID}-clear` : undefined} /> : null}
      <Pressable
        onPress={onOpen}
        disabled={disabled}
        accessibilityRole="button"
        accessibilityLabel={label}
        accessibilityValue={{ text: shown }}
        accessibilityState={{ disabled }}
        className={`h-touch justify-center rounded-pp-md bg-pp-sunken px-3.5 active:bg-pp-outline ${disabled ? "opacity-40" : ""}`}
        testID={testID}
      >
        <Text variant="label-lg" tabular className={valueLabel === null ? "text-pp-ink-muted" : "text-pp-ink"}>
          {shown}
        </Text>
      </Pressable>
    </View>
  );
}

export const DateField = memo(function DateField({ value, onChange, min, max, ...rest }: DateFieldProps) {
  const { pickDay } = useDateDialog();
  return <FieldBody {...rest} onOpen={() => pickDay({ value, min, max, title: rest.label, onPick: onChange })} />;
});

export const TimeField = memo(function TimeField({ value, onChange, min, max, onOutOfRange, ...rest }: TimeFieldProps) {
  const { pickClock } = useDateDialog();
  return <FieldBody {...rest} onOpen={() => pickClock({ value, min, max, title: rest.label, onPick: onChange, onOutOfRange })} />;
});
