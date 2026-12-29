# auth (app) - CLAUDE.md
STRICT: yes

> Status: built (M5, 26 Dec 2026). Sign-in, the session, and the routing gate.

**STRICT module.** It holds the sign-in token. Do not change how the token is stored, read, sent or ended, or what counts as a session, without stating the change and the reason in the plan or PR description and adding a note here.

## Purpose
Signs a person in (Google through Android's own account sheet, or a one-time email link opened by Android App Links), keeps the session in `expo-secure-store`, attaches it to every API call, ends it (401, sign-out), and decides which part of the app may show (`gate.ts`). After a session exists it runs the offline sync's sign-in steps exactly as `lib/offline-sync/CLAUDE.md` says.

## Rules (must)
- The token lives ONLY in `expo-secure-store` (`token-store.ts`, `WHEN_UNLOCKED_THIS_DEVICE_ONLY`), mirrored in memory by `session.ts`. Never AsyncStorage, SQLite, a file, the query cache, a log line, an error message or a crash report.
- A session comes ONLY from the **`set-auth-token` response header**, used exactly as sent (`readAuthToken`). Never a JSON body's `token` (the bare session id: unsigned, and the API refuses it). See `penny-plan-backend/src/modules/auth/CLAUDE.md`, "Change (Dec 26, 2026)".
- Every API call gets `Authorization: Bearer <token>` from `authHeaders()` in `lib/query/api.ts`. A 401 for the CURRENT token ends the session (`markExpired`): the token is dropped, the person's id and email are kept for "Please sign in", the outbox is never touched. A 401 for an older token (a call in flight) is ignored.
- The API is called directly at `EXPO_PUBLIC_API_URL` (never the web proxy). Better Auth's routes (`/v1/auth/*`) are not in the OpenAPI contract, so `auth-api.ts` is the ONE place allowed to use raw `fetch`; keep it to those routes.
- The email link: POST `/v1/auth/sign-in/magic-link` with `callbackURL: "pennyplan://auth/callback"`; the emailed https link opens `/sign-in/confirm?token=…` in the app (App Links); the app GETs `/v1/auth/magic-link/verify?token=…` with NO callbackURL. A link token is spent at most once (`email-link.ts`). The session never travels in a `pennyplan://` link; `/auth/callback` only ever says "that opened in your browser".
- Google: `@react-native-google-signin/google-signin` with `webClientId` = `EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID` (the API's Google client); POST `/v1/auth/sign-in/social` `{ provider: "google", idToken: { token } }`. Closing the sheet is "cancelled": no message.
- The token is stored the moment it arrives (`startSession`), BEFORE `GET /v1/me`, so a used-up link is never wasted on a weak signal. The user id (the diary owner) comes from `GET /v1/me` `id`, never from Better Auth's user.
- After a session knows its user id: `claimPhone(db, userId)`; "ok" → `startOfflineSync(db, getUserId, onOutcome)`; "mismatch" (or a storage error while claiming) → the fallback screen with the unsent count, and `clearLocalData(db, { discardUnsent: true })` ONLY after the person chose it. `saveProfile` once `/v1/me` answers and the phone is theirs. No screen reads the diary until the claim for THIS person is "ok" (`gate.ts`).
- After saving a change in an outbox, screens call `requestSync()` (`phone.ts`): it moves `usePhone().pending` at once (even offline), then asks the triggers for a cycle (`SyncTriggers.request()`). A no-op when signed out, before the claim for THIS person is "ok", or once the sync is stopped; nothing after `needs-signin`. Screens never call `sendNow`.
- `subscribeSyncChanges(listener)` (`phone.ts`) is called once after each cycle that sent (`synced`, `sent > 0`) or pulled (`nothing` with `pulled > 0`) something; the root layout uses it for ONE `invalidateQueries({ queryKey: keys.derived })`. `phone.ts` stays free of React Query. A throwing listener never stops the others.
- A `needs-signin` sync outcome ends the session like a 401. After signing in again, the sync starts again (the root layout's `useSignedInWork`).
- Sign-out order (`sign-out.ts`): stop sync triggers → `prepareSignOut(db)` → if unsent > 0, confirm with the number ("stay" restarts the sync) → push unregister hook (M9) → POST `/v1/auth/sign-out` with the Bearer header (offline is fine) → forget the Google account → delete the token LAST. NEVER `clearLocalData` on sign-out.
- Version check on every start, signed in or not (`lib/queries/app-version.ts`): "required" blocks with Update required (the outbox untouched); "available" is one soft toast; a failure or no signal lets the app open.
- **No cookies, ever.** Every request sends `credentials: "omit"` (`lib/api/index.ts`, `auth-api.ts`, `lib/query/upload.ts`, `lib/query/download.ts`). Expo's fetch defaults to `"include"` and keeps cookies from Better Auth's answers; a request that carries one makes Better Auth demand an `Origin` the app does not send (403 `MISSING_OR_NULL_ORIGIN`).

## Never
- Never log, print, toast or send the token anywhere but the `Authorization` header and `/v1/auth/sign-out`.
- Never accept a session from a deep link, a URL parameter, or a response body.
- Never hard-code the website domain or a Google client id: they come from `EXPO_PUBLIC_WEB_URL` and `EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID`.
- Never clear the diary or an outbox from here except the fallback's explicit choice.

## Files
`config.ts` (env values, `APP_CALLBACK_URL`) · `token-store.ts` (secure storage) · `session.ts` (state, `getUserId`, `getToken`, `useSession`) · `auth-api.ts` (Better Auth doors, `readAuthToken`) · `google.ts` (the account sheet) · `sign-in.ts` (flows, `RESEND_SECONDS`) · `email-link.ts` (spend a link once) · `email-app.ts` ("Open email app") · `phone.ts` (claim, sync start/stop, sync mark and `syncMarkFor`, refused count, `usePhone`, `requestSync`, `subscribeSyncChanges`) · `sign-out.ts` (`signOut`, `setPushUnregister`) · `use-sign-out.ts` (hook + Android confirm for Settings) · `use-signed-in-work.ts` (root layout) · `gate.ts` / `gate-context.ts` (which routes may show).

## Library choice: `@react-native-google-signin/google-signin` (free edition, v17)
Maintained (releases through Oct 2026), autolinks in a dev build with no config plugin needed on Android (its plugin is only for iOS or Firebase, so it is NOT in app.json), gives the ID token for a web client id, and reports "cancelled" cleanly. Its Android side uses Google's legacy Sign-In SDK (deprecated by Google, still working). Moving to Credential Manager later (its paid "Universal Sign In" edition, or another Credential Manager library) changes only `google.ts`. iPhone later needs its plugin with `iosUrlScheme`.

## Owner setup (none of it can be done from code)
- **Google Cloud** (same project as the web's OAuth client): create an OAuth client of type **Android**, package `ng.com.pennyplan.app`, with the **SHA-1** of each signing key: the debug keystore (dev builds), the EAS upload key, and the **Play App Signing** key (Play Console → App integrity). One Android client per SHA-1 if needed. The app never uses the Android client id; it sends the web client id.
- `EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID` = the existing web client id (the API's `GOOGLE_CLIENT_ID`), set in each EAS profile.
- **App Links**: `EXPO_PUBLIC_WEB_URL` = the website's https address, set per profile in `eas.json`: `production` is `https://www.pennyplan.com.ng`; `development` and `preview` are the staging site `https://penny-plan-vert.vercel.app`, because the staging API's emails link there (its `APP_BASE_URL`). The link filter is native, so changing it needs a new build. The website must serve `/.well-known/assetlinks.json` naming `ng.com.pennyplan.app` with the **SHA-256** of every signing key (web task W1). Without it, the link opens the website.
- An end-to-end check needs: a dev build on a phone (`npx expo run:android`), the API running with Google and email set up, the two env values above, and the debug SHA-1 registered.

## Testing
`session.test.ts` (token only in secure storage, never logged, header attached, 401 ends the right session) · `auth-api.test.ts` (`set-auth-token` only, `body.token` refused, request shapes) · `sign-in.test.ts` (Google cancelled, token kept before `/v1/me`) · `phone.test.ts` (claim, mismatch fallback, needs-signin, the "check" mark for refused entries and debts on a real diary, `requestSync` and its no-ops, coalescing through the real triggers, `subscribeSyncChanges`) · `test/screens/root-sync-refresh.test.tsx` (the root layout refreshes `derived` once) · `sign-out.test.ts` (order, unsent confirm, token deleted last, outbox untouched) · `gate.test.ts` and `test/screens/routing.test.tsx` (routing guard) · `test/screens/sign-in.test.tsx` (screen states) · `app-config.test.ts` (App Links filter). Native modules are mocked in `__mocks__/`.

## Change notes
- **26 Dec 2026 (sync-core):** `phone.ts` gained `requestSync()` and `subscribeSyncChanges()`, and now keeps the claimed diary (`runningDb`, cleared by `stopPhoneSync`) and the `SyncTriggers` handle (was a plain stop function) so a request reaches the same triggers. Why: a local write never started a send, and nothing refreshed derived numbers after a send. No change to the token, the session, sign-in, sign-out order or the claim. `app/_layout.tsx` subscribes once (one `useEffect`, before the early return).
- **27 Dec 2026 (device fix):** every request now sends `credentials: "omit"`. Why: on the phone, a cookie kept from an earlier sign-in rode along on the next sign-in, and Better Auth refused it (403, missing Origin), so Google and the email link both failed after any sign-out. The token, its storage and the Bearer header are unchanged.
- **28 Dec 2026 (device fix):** `auth-api.ts` sends `Cache-Control: no-store` as a header instead of the `cache` option, which React Native turns into `_=<time>` on a GET address (see `lib/api/CLAUDE.md`). The token, its storage and the Bearer header are unchanged.
- **28 Dec 2026 (home polish):** `phone.ts` now also counts what the server refused (`PhoneState.refused`: rejected items in the entry and debt outboxes, one per item as Settings › On this phone lists them, read with `waitingItems` only when `outboxCounts` says there is any), and the sync mark has a fifth state, `"check"`, worked out by `syncMarkFor`: offline → sending → check → waiting → saved. Why: the header showed the green "all saved" tick while a refused entry sat on the phone, because it counted pending only. `requestSync()` re-reads both counts, so fixing or deleting the refused entry (which drops its refused copy) moves the mark at once. Still free of React Query. No change to the token, the session, sign-in, sign-out order or the claim.

## Related
Root `CLAUDE.md` ("Routes"); `lib/offline-sync/CLAUDE.md`; API `src/modules/auth/CLAUDE.md`; spec `SPEC_MOBILE_APP_Latest.md` 3.1, 3.2, 4.1, 13.2.
