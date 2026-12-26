/**
 * Sign-in settings that come from the build's environment. None is hard-coded: the owner sets them per EAS profile
 * (see lib/auth/CLAUDE.md, "Owner setup"). Missing values never crash the app; the matching sign-in method says it
 * could not open instead.
 */

/** Where the API sends the person back after an email link, as the API's trusted list allows (scheme AND authority). */
export const APP_CALLBACK_URL = "pennyplan://auth/callback";

/**
 * Google's "web" OAuth client id (the same one the API checks an ID token's audience against). The Android client is
 * only registered in Google Cloud (package + signing SHA-1); the app never names it.
 */
export function googleWebClientId(): string | null {
  const id = process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID?.trim();
  return id ? id : null;
}

/** The website's address (the email link points there; Android App Links open the app for its /sign-in/confirm path). */
export function webUrl(): string | null {
  const url = process.env.EXPO_PUBLIC_WEB_URL?.trim();
  return url ? url.replace(/\/+$/, "") : null;
}
