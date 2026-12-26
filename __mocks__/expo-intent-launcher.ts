/** Jest stand-in for expo-intent-launcher (used automatically). */
export const startActivityAsync = jest.fn(async () => ({ resultCode: 0 }));
