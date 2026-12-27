import type { components } from "@/lib/api/schema";
import { api, unwrap } from "@/lib/query/api";

/**
 * The app's push doors (M9), each wrapped once. Only `lib/push` calls these. The body carries the phone's push token and
 * install id: personal data, never logged, never put in an error message or a query key (lib/push/CLAUDE.md).
 */
export type RegisterDeviceBody = components["schemas"]["RegisterDeviceRequest"];

/** PUT /v1/push/devices: this phone may get notices (safe to repeat; a new token from the same install replaces the old). */
export const registerPushDevice = (body: RegisterDeviceBody): Promise<void> => unwrap(api.PUT("/v1/push/devices", { body })).then(() => undefined);

/** DELETE /v1/push/devices: stop notices to this install. Needs the session, so it runs BEFORE sign-out ends it. */
export const unregisterPushDevice = (deviceId: string): Promise<void> => unwrap(api.DELETE("/v1/push/devices", { body: { deviceId } })).then(() => undefined);
