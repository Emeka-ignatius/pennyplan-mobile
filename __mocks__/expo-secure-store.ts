/**
 * Jest stand-in for expo-secure-store (used automatically for every test: it sits next to node_modules). An in-memory
 * Keystore; tests read `__store` to check what was kept and `__calls` for the order of writes.
 */
export const WHEN_UNLOCKED_THIS_DEVICE_ONLY = 6;
export const __store = new Map<string, string>();
export const __calls: string[] = [];

export const getItemAsync = jest.fn(async (key: string) => __store.get(key) ?? null);
export const setItemAsync = jest.fn(async (key: string, value: string) => {
  __calls.push(`set:${key}`);
  __store.set(key, value);
});
export const deleteItemAsync = jest.fn(async (key: string) => {
  __calls.push(`delete:${key}`);
  __store.delete(key);
});
