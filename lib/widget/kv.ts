import { Storage } from "expo-sqlite/kv-store";

/**
 * The phone's small key-value store (expo-sqlite's, already in the app; no new dependency) for the widget's snapshot
 * and settings and for shared text waiting for sign-in. It stays on this phone and is never sent anywhere. Every call
 * swallows a storage problem: a widget or a share must never crash the app (the caller treats a failed read as "none").
 * Never put the sign-in token here (lib/auth keeps it in secure storage only).
 */
export interface PhoneKv {
  get(key: string): string | null;
  set(key: string, value: string): boolean;
  remove(key: string): void;
}

export const phoneKv: PhoneKv = {
  get: (key) => {
    try {
      const value = Storage.getItemSync(key);
      return typeof value === "string" ? value : null;
    } catch {
      return null;
    }
  },
  set: (key, value) => {
    try {
      Storage.setItemSync(key, value);
      return true;
    } catch {
      return false;
    }
  },
  remove: (key) => {
    try {
      Storage.removeItemSync(key);
    } catch {
      // nothing kept, nothing to remove
    }
  },
};

/** An in-memory store with the same shape, for tests. */
export function memoryKv(): PhoneKv & { data: Map<string, string> } {
  const data = new Map<string, string>();
  return {
    data,
    get: (key) => data.get(key) ?? null,
    set: (key, value) => {
      data.set(key, value);
      return true;
    },
    remove: (key) => void data.delete(key),
  };
}
