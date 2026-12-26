import { GoogleSignin, isCancelledResponse, isErrorWithCode, statusCodes } from "@react-native-google-signin/google-signin";

import { googleWebClientId } from "./config";

/**
 * Google sign-in with Android's own Google account sheet (owner decision, 26 Dec 2026): no browser and no
 * `pennyplan://` link, so the session can never be caught by another app. The phone gives us a Google ID token whose
 * audience is the WEB client id (`serverClientId` / `webClientId`), which is what the API checks.
 *
 * Library: `@react-native-google-signin/google-signin` (free edition). See lib/auth/CLAUDE.md for why, and what changes
 * if it moves to Credential Manager later (only this file).
 */
export type GoogleOutcome =
  | { type: "token"; idToken: string }
  /** the person closed the sheet: calm, no message */
  | { type: "cancelled" }
  /** no Google Play services, no client id in this build, or Google refused: offer the email link */
  | { type: "unavailable" };

let configuredFor: string | null = null;

function configure(): boolean {
  const webClientId = googleWebClientId();
  if (!webClientId) return false;
  if (configuredFor !== webClientId) {
    // Only the ID token is needed: no offline access, no extra scopes beyond Google's basic profile and email.
    GoogleSignin.configure({ webClientId, offlineAccess: false });
    configuredFor = webClientId;
  }
  return true;
}

export async function getGoogleIdToken(): Promise<GoogleOutcome> {
  if (!configure()) return { type: "unavailable" };
  try {
    await GoogleSignin.hasPlayServices({ showPlayServicesUpdateDialog: true });
    const response = await GoogleSignin.signIn();
    if (isCancelledResponse(response)) return { type: "cancelled" };
    const idToken = response.data.idToken;
    return idToken ? { type: "token", idToken } : { type: "unavailable" };
  } catch (error) {
    if (isErrorWithCode(error) && (error.code === statusCodes.SIGN_IN_CANCELLED || error.code === statusCodes.IN_PROGRESS)) return { type: "cancelled" };
    return { type: "unavailable" };
  }
}

/** Forget the Google account picked last time, so the next sign-in offers the account sheet again. Never throws. */
export async function forgetGoogleAccount(): Promise<void> {
  try {
    if (configure()) await GoogleSignin.signOut();
  } catch {
    // nothing to forget, or no Play services: fine
  }
}
