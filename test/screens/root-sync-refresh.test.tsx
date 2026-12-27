// The root layout owns the QueryClient: after a sync that sent or pulled something (lib/auth/phone.ts says so through
// subscribeSyncChanges), it refreshes everything worked out from the diary with ONE invalidateQueries({ queryKey: keys.derived }).
import { QueryClient } from "@tanstack/react-query";
import { render, waitFor } from "@testing-library/react-native";

import { keys } from "@/lib/query/keys";

const mockListeners = new Set<() => void>();
const mockClient = new QueryClient();
jest.mock("../../global.css", () => ({}));
jest.mock("expo-font", () => ({ useFonts: () => [true, null] }));
jest.mock("expo-splash-screen", () => ({ preventAutoHideAsync: jest.fn(async () => undefined), setOptions: jest.fn(), hide: jest.fn() }));
jest.mock("@/components/shell/guarded-stack", () => ({ GuardedStack: () => null }));
jest.mock("@/lib/offline-sync/runtime", () => ({ watchNetwork: () => () => undefined, getDb: () => new Promise(() => undefined) }));
jest.mock("@/lib/queries/app-version", () => ({ useAppVersion: () => ({ advice: "ok", storeUrl: null }) }));
jest.mock("@/lib/auth/session", () => ({
  ...jest.requireActual("@/lib/auth/session"),
  loadSession: jest.fn(async () => undefined),
}));
jest.mock("@/lib/query/client", () => ({ createQueryClient: () => mockClient, watchAppFocus: () => () => undefined }));
jest.mock("@/lib/auth/phone", () => ({
  ...jest.requireActual("@/lib/auth/phone"),
  subscribeSyncChanges: (listener: () => void) => {
    mockListeners.add(listener);
    return () => mockListeners.delete(listener);
  },
}));

// eslint-disable-next-line import/first
import RootLayout from "@/app/_layout";

describe("the root layout after a sync", () => {
  it("listens once, refreshes 'derived' once per sync that changed something, and stops listening when it goes", async () => {
    const invalidate = jest.spyOn(mockClient, "invalidateQueries").mockResolvedValue(undefined);
    const view = await render(<RootLayout />);
    await waitFor(() => expect(mockListeners.size).toBe(1));
    expect(invalidate).not.toHaveBeenCalled(); // nothing until a sync says so
    for (const listener of mockListeners) listener();
    expect(invalidate).toHaveBeenCalledTimes(1);
    expect(invalidate).toHaveBeenCalledWith({ queryKey: keys.derived });
    await view.unmount();
    expect(mockListeners.size).toBe(0);
  });
});
