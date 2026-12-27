import { DateTimePickerAndroid, type AndroidNativeProps } from "@react-native-community/datetimepicker";
import { act } from "@testing-library/react-native";

/**
 * Answers the Android date/time dialog in tests (the stub in `__mocks__/@react-native-community/datetimepicker.tsx`
 * records each `open`). `chooseDay("2026-12-20")` / `chooseTime("19:30")` press OK on that value; `closeDialog()` backs out.
 */
const open = () => jest.mocked(DateTimePickerAndroid.open);

/** What the last dialog was opened with, or undefined when none was opened. */
export const lastDialog = (): AndroidNativeProps | undefined => open().mock.calls.at(-1)?.[0];

export const dialogCount = () => open().mock.calls.length;

export function resetDialog() {
  open().mockClear();
  jest.mocked(DateTimePickerAndroid.dismiss).mockClear();
}

function answer(date: Date) {
  const props = lastDialog();
  if (!props) throw new Error("no dialog was opened");
  return act(async () => props.onValueChange?.({ nativeEvent: { timestamp: date.getTime(), utcOffset: 60 } }, date));
}

/** OK on a day; the dialog hands back that day at the time it was opened on (noon), like the real one. */
export function chooseDay(day: string) {
  const [y, m, d] = day.split("-").map(Number);
  const opened = lastDialog()?.value ?? new Date();
  return answer(new Date(y!, m! - 1, d!, opened.getHours(), opened.getMinutes()));
}

/** OK on a time, today. */
export function chooseTime(time: string) {
  const [h, min] = time.split(":").map(Number);
  const now = new Date();
  return answer(new Date(now.getFullYear(), now.getMonth(), now.getDate(), h!, min!));
}

export function closeDialog() {
  const props = lastDialog();
  if (!props) throw new Error("no dialog was opened");
  return act(async () => props.onDismiss?.());
}
