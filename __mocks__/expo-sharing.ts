/** Jest stand-in for expo-sharing (used automatically): nothing shared unless a test says so. */
export const getSharedPayloads = jest.fn(() => [] as { value?: string; mimeType?: string; shareType?: string }[]);
export const clearSharedPayloads = jest.fn();
export const getResolvedSharedPayloadsAsync = jest.fn(async () => []);
export const shareAsync = jest.fn(async () => undefined);
export const isAvailableAsync = jest.fn(async () => true);
export const useIncomingShare = jest.fn(() => ({ sharedPayloads: [], resolvedSharedPayloads: [], clearSharedPayloads: jest.fn(), isResolving: false, error: null, refreshSharePayloads: jest.fn() }));
