/** Jest stand-in for expo-clipboard: tests set `__clipboard.text` (or `fail`) and check `getStringAsync` was called only on a tap. */
export const __clipboard = { text: "", fail: false };
export const getStringAsync = jest.fn(async () => {
  if (__clipboard.fail) throw new Error("not allowed");
  return __clipboard.text;
});
