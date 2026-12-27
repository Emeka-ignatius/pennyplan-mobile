/**
 * Jest stand-in for expo-notifications (used automatically for every test: it sits next to node_modules). Nothing
 * native, nothing left running. Tests drive it through the `__` helpers and read `__calls` for the order of steps.
 */
type Listener<T> = (event: T) => void;

export const DEFAULT_ACTION_IDENTIFIER = "expo.modules.notifications.actions.DEFAULT";
export const AndroidImportance = { UNKNOWN: 0, UNSPECIFIED: 1, NONE: 2, MIN: 3, LOW: 4, DEFAULT: 5, HIGH: 6, MAX: 7 } as const;
export const PermissionStatus = { GRANTED: "granted", UNDETERMINED: "undetermined", DENIED: "denied" } as const;

interface MockPermission {
  status: "granted" | "undetermined" | "denied";
  canAskAgain: boolean;
}

const state = {
  permission: { status: "undetermined", canAskAgain: true } as MockPermission,
  /** what the person answers when asked */
  answer: { status: "granted", canAskAgain: true } as MockPermission,
  token: "ExponentPushToken[aaaaaaaaaaaaaaaaaaaa]",
  tokenThrows: false,
  lastResponse: null as unknown,
  handler: null as unknown,
};

/** Every call, in order ("channel:reminders", "token", "permission:ask", …). */
export const __calls: string[] = [];
const tokenListeners = new Set<Listener<unknown>>();
const responseListeners = new Set<Listener<unknown>>();

const sub = <T>(set: Set<Listener<T>>, listener: Listener<T>) => {
  set.add(listener);
  return { remove: () => void set.delete(listener) };
};
const asPermission = (p: MockPermission) => ({ status: p.status, granted: p.status === "granted", canAskAgain: p.canAskAgain, expires: "never" });

export const getPermissionsAsync = jest.fn(async () => {
  __calls.push("permission:read");
  return asPermission(state.permission);
});
export const requestPermissionsAsync = jest.fn(async () => {
  __calls.push("permission:ask");
  state.permission = { ...state.answer };
  return asPermission(state.permission);
});
export const getExpoPushTokenAsync = jest.fn(async (_options?: { projectId?: string }) => {
  __calls.push("token");
  if (state.tokenThrows) throw new Error("no push service on this phone");
  return { type: "expo", data: state.token };
});
export const setNotificationChannelAsync = jest.fn(async (id: string, channel: Record<string, unknown>) => {
  __calls.push(`channel:${id}`);
  return { id, ...channel };
});
export const setNotificationCategoryAsync = jest.fn(async (identifier: string, actions: unknown[]) => {
  __calls.push(`category:${identifier}`);
  return { identifier, actions };
});
export const setNotificationHandler = jest.fn((handler: unknown) => {
  state.handler = handler;
});
export const addPushTokenListener = jest.fn((listener: Listener<unknown>) => sub(tokenListeners, listener));
export const addNotificationResponseReceivedListener = jest.fn((listener: Listener<unknown>) => sub(responseListeners, listener));
export const getLastNotificationResponseAsync = jest.fn(async () => state.lastResponse);
export const clearLastNotificationResponseAsync = jest.fn(async () => {
  state.lastResponse = null;
});

// ------------------------------------------------------------------------------------------------ test helpers
export function __reset(): void {
  state.permission = { status: "undetermined", canAskAgain: true };
  state.answer = { status: "granted", canAskAgain: true };
  state.token = "ExponentPushToken[aaaaaaaaaaaaaaaaaaaa]";
  state.tokenThrows = false;
  state.lastResponse = null;
  state.handler = null;
  __calls.length = 0;
  tokenListeners.clear();
  responseListeners.clear();
  for (const fn of [getPermissionsAsync, requestPermissionsAsync, getExpoPushTokenAsync, setNotificationChannelAsync, setNotificationCategoryAsync, setNotificationHandler, addPushTokenListener, addNotificationResponseReceivedListener, getLastNotificationResponseAsync, clearLastNotificationResponseAsync]) fn.mockClear();
}
export const __setPermission = (p: MockPermission) => void (state.permission = { ...p });
export const __setAnswer = (p: MockPermission) => void (state.answer = { ...p });
export const __setToken = (token: string) => void (state.token = token);
export const __setTokenThrows = (on: boolean) => void (state.tokenThrows = on);
export const __setLastResponse = (response: unknown) => void (state.lastResponse = response);
export const __handler = () => state.handler as { handleNotification: (n: unknown) => Promise<Record<string, unknown>> } | null;
export const __listenerCounts = () => ({ token: tokenListeners.size, response: responseListeners.size });
/** the phone's push service handed out a new device token */
export const __emitToken = () => {
  for (const l of [...tokenListeners]) l({ type: "android", data: "fcm-device-token" });
};
/** a person tapped a notification while the app was running */
export const __emitResponse = (response: unknown) => {
  for (const l of [...responseListeners]) l(response);
};
/** A tap on a notice the API sent (`data` as expo-pusher.ts sends it). */
export const __response = (data: Record<string, unknown>, actionIdentifier = DEFAULT_ACTION_IDENTIFIER, id = "n-1") => ({
  actionIdentifier,
  notification: { date: 1, request: { identifier: id, content: { title: "t", body: "b", data, categoryIdentifier: null }, trigger: null } },
});
