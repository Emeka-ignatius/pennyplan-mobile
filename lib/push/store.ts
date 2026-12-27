import * as Crypto from "expo-crypto";
import * as SecureStore from "expo-secure-store";

/**
 * What lib/push keeps on the phone, all in `expo-secure-store` (the push token and the install id are personal data:
 * never AsyncStorage, a log line, an error message or a query key). Every read and write swallows the Keystore's own
 * trouble: push is never worth a crash.
 *
 *   install id   a random id made once per install, sent as `deviceId` (the API's way to say "this phone")
 *   registered   who this install last registered for, with which token and app version, so the same thing is never
 *                sent twice; cleared on sign-out (and after account deletion)
 *   off          "this person turned reminders off on this phone", so the app never registers again by itself
 */
export const INSTALL_ID_KEY = "pennyplan.push.install.v1";
export const REGISTERED_KEY = "pennyplan.push.registered.v1";
export const OFF_KEY = "pennyplan.push.off.v1";

const OPTIONS: SecureStore.SecureStoreOptions = { keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY };
/** the API's rule for a deviceId: 8 to 64 letters, digits, "-" or "_" */
const DEVICE_ID = /^[A-Za-z0-9_-]{8,64}$/;

async function read(key: string): Promise<string | null> {
  try {
    return await SecureStore.getItemAsync(key, OPTIONS);
  } catch {
    return null;
  }
}
async function write(key: string, value: string): Promise<void> {
  try {
    await SecureStore.setItemAsync(key, value, OPTIONS);
  } catch {
    // not kept: the worst case is one extra registration next time
  }
}
async function remove(key: string): Promise<void> {
  try {
    await SecureStore.deleteItemAsync(key, OPTIONS);
  } catch {
    // nothing to do
  }
}

/** This install's id, made the first time it is asked for. */
export async function installId(): Promise<string> {
  const kept = await read(INSTALL_ID_KEY);
  if (kept && DEVICE_ID.test(kept)) return kept;
  const made = globalThis.crypto?.randomUUID?.() ?? Crypto.randomUUID();
  await write(INSTALL_ID_KEY, made);
  return made;
}

export interface Registered {
  userId: string;
  token: string;
  deviceId: string;
  appVersion: string | null;
}

export async function readRegistered(): Promise<Registered | null> {
  const raw = await read(REGISTERED_KEY);
  if (!raw) return null;
  try {
    const r = JSON.parse(raw) as Partial<Registered>;
    return typeof r.userId === "string" && typeof r.token === "string" && typeof r.deviceId === "string" ? { userId: r.userId, token: r.token, deviceId: r.deviceId, appVersion: r.appVersion ?? null } : null;
  } catch {
    return null;
  }
}
export const saveRegistered = (r: Registered): Promise<void> => write(REGISTERED_KEY, JSON.stringify(r));
export const clearRegistered = (): Promise<void> => remove(REGISTERED_KEY);

/** True when THIS person turned reminders off on this phone (another person signing in starts fresh). */
export const isTurnedOff = async (userId: string): Promise<boolean> => (await read(OFF_KEY)) === userId;
export const setTurnedOff = (userId: string, off: boolean): Promise<void> => (off ? write(OFF_KEY, userId) : remove(OFF_KEY));
