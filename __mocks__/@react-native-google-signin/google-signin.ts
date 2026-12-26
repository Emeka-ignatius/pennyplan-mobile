/** Jest stand-in for the native Google sign-in module (used automatically). Tests set what `signIn` answers. */
export const statusCodes = { SIGN_IN_CANCELLED: "SIGN_IN_CANCELLED", IN_PROGRESS: "IN_PROGRESS", PLAY_SERVICES_NOT_AVAILABLE: "PLAY_SERVICES_NOT_AVAILABLE", SIGN_IN_REQUIRED: "SIGN_IN_REQUIRED" };
export const GoogleSignin = {
  configure: jest.fn(),
  hasPlayServices: jest.fn(async () => true),
  signIn: jest.fn(async (): Promise<unknown> => ({ type: "cancelled", data: null })),
  signOut: jest.fn(async () => null),
};
export const isCancelledResponse = (r: { type: string }) => r.type === "cancelled";
export const isSuccessResponse = (r: { type: string }) => r.type === "success";
export const isErrorWithCode = (e: unknown): e is { code: string } => typeof e === "object" && e !== null && "code" in e;
