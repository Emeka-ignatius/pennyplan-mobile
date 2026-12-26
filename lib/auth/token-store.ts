import * as SecureStore from "expo-secure-store";

/**
 * The ONLY place the sign-in token is kept: `expo-secure-store` (Android Keystore). Never AsyncStorage, SQLite, a file,
 * a query cache, a log line or a crash report. Nothing here logs, and a thrown error never carries the token.
 *
 * One record holds the token and who it belongs to, so the app can start offline already knowing the person:
 *  - `token` null means the session ended on the server (401): the person sees "Please sign in", and their unsent work
 *    stays on the phone. `userId`/`email` are kept only to say "Use ada@example.com so they stay in your diary".
 *  - `userId` null means the token arrived but `GET /v1/me` has not answered yet (signing in with no signal).
 * Signing out deletes the record.
 */
export interface StoredSession {
  token: string | null;
  /** the app's own user id (GET /v1/me `id`), the diary's owner */
  userId: string | null;
  email: string | null;
}

export const SESSION_KEY = "pennyplan.session.v1";

const OPTIONS: SecureStore.SecureStoreOptions = { keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY };

const isText = (v: unknown): v is string => typeof v === "string" && v.length > 0;

export async function readStoredSession(): Promise<StoredSession | null> {
  let raw: string | null;
  try {
    raw = await SecureStore.getItemAsync(SESSION_KEY, OPTIONS);
  } catch {
    return null; // the Keystore could not read it (e.g. restored from a backup to a new phone): signed out
  }
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as Partial<StoredSession>;
    const session: StoredSession = {
      token: isText(parsed.token) ? parsed.token : null,
      userId: isText(parsed.userId) ? parsed.userId : null,
      email: isText(parsed.email) ? parsed.email : null,
    };
    return session.token || session.userId ? session : null;
  } catch {
    return null;
  }
}

export async function writeStoredSession(session: StoredSession): Promise<void> {
  await SecureStore.setItemAsync(SESSION_KEY, JSON.stringify(session), OPTIONS);
}

export async function deleteStoredSession(): Promise<void> {
  await SecureStore.deleteItemAsync(SESSION_KEY, OPTIONS);
}
