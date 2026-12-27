/**
 * Jest stand-in for @react-native-community/datetimepicker (used automatically). The Android dialog cannot open in a test:
 * `DateTimePickerAndroid.open` only records what it was asked, and `test/date-dialog.ts` answers it (a day or time chosen,
 * or the dialog closed). Nothing is left open or running.
 */
export const DateTimePickerAndroid = {
  open: jest.fn(),
  dismiss: jest.fn(async () => true),
};

export default function DateTimePicker(): null {
  return null;
}
