import { router } from "expo-router";

import type { SyncState } from "@/components/pp/app-header";

/**
 * What tapping the header's sync mark does, for both tab frames (personal and business). It opens Settings › On this phone only
 * when something there needs the person ("check this": a change the server could not take); otherwise the mark is a quiet status.
 */
export const syncPressFor = (sync: SyncState): (() => void) | undefined => (sync === "check" ? () => router.push("/settings/phone") : undefined);
