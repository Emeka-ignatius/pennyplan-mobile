import type { ConfigContext, ExpoConfig } from "expo/config";

/**
 * app.json plus the parts that depend on the build's environment.
 *
 * Android App Links (sign-in by email): the emailed link `${EXPO_PUBLIC_WEB_URL}/sign-in/confirm?token=…` opens the app
 * instead of the browser. `autoVerify` makes Android check the website's `/.well-known/assetlinks.json` (web task W1),
 * which must name `ng.com.pennyplan.app` and the SHA-256 of every signing key. The domain (confirmed 26 Dec 2026:
 * https://www.pennyplan.com.ng) is set per build profile in eas.json and in .env; it is read from the environment so a
 * test build can point elsewhere. With no EXPO_PUBLIC_WEB_URL, no link filter is added (the email link then opens the website).
 */
export function appLinkHost(webUrl: string | undefined): string | null {
  if (!webUrl?.trim()) return null;
  try {
    const url = new URL(webUrl.trim());
    return url.protocol === "https:" ? url.host : null; // App Links are https only
  } catch {
    return null;
  }
}

/**
 * Push (M9): Android needs Firebase's `google-services.json` in the build for Expo's push service to hand out a token.
 * It is not a secret, but it is kept out of git: an EAS "file" environment variable `GOOGLE_SERVICES_JSON` gives its
 * path at build time (locally: `GOOGLE_SERVICES_JSON=./google-services.json`). Without it the build still works; the
 * phone just gets no push token (lib/push says so calmly). Owner steps: lib/push/CLAUDE.md.
 */
export function googleServicesFile(value: string | undefined): string | null {
  const path = value?.trim();
  return path ? path : null;
}

export default ({ config }: ConfigContext): ExpoConfig => {
  const host = appLinkHost(process.env.EXPO_PUBLIC_WEB_URL);
  const intentFilters = host
    ? [
        {
          action: "VIEW",
          autoVerify: true,
          data: [{ scheme: "https", host, pathPrefix: "/sign-in/confirm" }],
          category: ["BROWSABLE", "DEFAULT"],
        },
      ]
    : [];
  const firebase = googleServicesFile(process.env.GOOGLE_SERVICES_JSON);
  return {
    ...(config as ExpoConfig),
    android: { ...config.android, ...(firebase ? { googleServicesFile: firebase } : {}), intentFilters: [...(config.android?.intentFilters ?? []), ...intentFilters] },
  };
};
