# push (app) - CLAUDE.md
STRICT: yes

> Status: built (M9, 26 Dec 2026). Real delivery not yet tried on a phone: it needs the owner steps below.

**STRICT module.** The Expo push token and the install id are **personal data** (they reach one person's phone). Do not change where they are kept, what is sent, or when, without stating the change and the reason in the plan or PR description and adding a note here.

## Purpose
Reminders on this phone (spec 3.3, decision D6: **Expo's push service**, which hands Android notices to Firebase Cloud Messaging with the FCM key the owner uploaded to the Expo project; the app and the API hold no Firebase key). Registers this phone with the API, unregisters it on sign-out, makes the Android channel, asks for permission only from a tap, and opens the right screen when a notice is tapped.

## Rules (must)
- **Never** log, toast, throw or put in a query key the push token or the install id. They live only in `expo-secure-store` (`store.ts`) and in the body of `PUT/DELETE /v1/push/devices` (`lib/queries/push.ts`).
- **The phone never builds a notice's text.** Every word on a notice comes from the API (`lockScreenText` in `penny-plan-backend/src/modules/notifications/messages.ts`): no money amount, percentage, figure or name, ever. The only words made here are the channel's name, the "Log a spend" button and the Settings row (`lib/messages-native/push-copy.ts`, tested for no figures or names).
- **Permission is asked only from a tap** on "Reminders on this phone" (Settings › Reminders, `turnOn`), never on first launch, never by `syncPush`. After a no that Android won't ask again (`canAskAgain: false`), the row explains and opens the phone's settings (`Linking.openSettings()`); no nagging. (The web also offers push in a one-time full-screen primer once the app settles; the app does not have one yet.)
- The Android channel `reminders` (the id the API sends to, `ANDROID_CHANNEL_ID` in the API's `expo-pusher.ts`) and the `log-spend` category (its "Log a spend" button) are made **before** any token is asked for and before the permission question (Android 13). Importance default, the phone's default sound.
- **Register** (`syncPush`) only when: the build has an EAS project id (else a calm no-op with a development-only console line), the phone is claimed for THIS person (`claimedUser()`: signed in and `usePhone().claim === "ok"` for them), notifications are allowed, and the person did not turn it off here. Sends only when the person, token, install id or app version changed since the last success (`registered` record), or when the phone's push service hands out a new token (`addPushTokenListener` → `force`). One run at a time.
- Body: `{ token, provider: "EXPO", platform, deviceId, appVersion }` (the API's `registerDeviceSchema`). `deviceId` is a random UUID made once per install.
- **Unregister on sign-out:** `startPush` calls `setPushUnregister(unregisterForSignOut)`; lib/auth's `signOut` calls it after the unsent confirm and BEFORE the server sign-out and the token deletion (never reorder sign-out). It sends `DELETE /v1/push/devices { deviceId }` only if this install registered, never waits more than 5 s, never throws, and clears the `registered` record either way. After **account deletion** (`components/settings/delete-account.ts`) the API already removed the rows with the account, so sign-out's push step is only `forgetPushLocally` (no call).
- **Turned off here** (`turnOff`): remembered per person (`off` record), and the API forgets this install (now, or at the next `syncPush` if there was no signal). The app never registers again by itself until switched on.
- **Taps** (`routing.ts`): only the listed places ever open (`/add`, `/budgets`, `/insights`, `/debts`, `/settings/reminders`, else `/home`): the "Log a spend" button and the daily reminder open quick add. Cold start (`getLastNotificationResponseAsync`, then cleared) and warm (listener), each tap once. `usePushWork` opens it only when the gate is `app` and "/" has redirected; while `loading`/`finishing` it waits; any other gate (signed out, setup, another person's phone) drops it: the tap just opened the app.
- With the app open, a notice shows as a banner and in the list, with sound; never a badge count.
- Android only adds a token when Firebase is in the build: `google-services.json` via `GOOGLE_SERVICES_JSON` (below). Without it, `getExpoPushTokenAsync` fails and `syncPush` answers `no-token`, calmly.

## Files
`push.ts` (`syncPush`, `turnOn`, `turnOff`, `unregisterForSignOut`, `forgetPushLocally`, `ensureChannels`, `readPermission`, `readPhonePush`, `projectId`) · `store.ts` (install id, `registered`, `off`, all in secure storage) · `routing.ts` (`hrefForNotification`) · `start.ts` (`startPush`: handler, sign-out hook, channel, listeners, cold-start tap) · `use-push-work.ts` (root layout: start, register when claimed, open taps when the gate allows) · `use-phone-push.ts` (Settings row state and its two actions; reads again when the app comes back from the phone's settings).
Wired in: `app/_layout.tsx` (`usePushWork`, one call in `Shell`), `app/(app)/settings/reminders.tsx` (the row and each kind's "On this phone" = the PUSH channel, the same channel as the web's push), `components/settings/delete-account.ts`.

## Owner setup (none of it can be done from code)
1. **EAS project:** `eas init` in this repo (writes `expo.extra.eas.projectId` into app.json; commit that). Until then, push is a no-op and Settings says "not ready in this version".
2. **Firebase (Android app):** in the Firebase project you made, add an Android app with package `ng.com.pennyplan.app`; download `google-services.json`. Do NOT commit it (git-ignored).
3. **Give the file to EAS:** `eas env:create --name GOOGLE_SERVICES_JSON --type file --value ./google-services.json --environment development --environment preview --environment production --visibility secret` (or expo.dev › Project › Environment variables › File). For a local build: put the file in the repo root and run with `GOOGLE_SERVICES_JSON=./google-services.json`.
4. **FCM V1 key on Expo:** Firebase console › Project settings › Service accounts › Generate new private key (JSON). Upload it with `eas credentials` › Android › production › Google Service Account › "Manage your Google Service Account Key for Push Notifications (FCM V1)" (or expo.dev › Project › Credentials). Never put it in this repo or the API.
5. Optional, later: switch on "Enhanced push security" in the Expo project and set the API's `EXPO_ACCESS_TOKEN` (the API already sends it when set).

## End-to-end check (needs a phone)
1. Steps 1-4 done; the API running with the `native_push_tokens` migration applied and `EXPO_PUBLIC_API_URL` pointing at it.
2. `eas build --profile development --platform android` (or `npx expo run:android` with `GOOGLE_SERVICES_JSON` set), install on an Android 13+ phone.
3. Sign in, finish setup. Expect no permission question yet. Settings › Reminders › "Reminders on this phone" → the Android question → Allow → "Reminders are on for this phone". The API's `native_push_tokens` has one row for you.
4. Settings › Reminders: daily reminder › "On this phone" on. Send a test with `POST /v1/notifications/test` signed in as yourself (no screen calls it yet; expect `app: "sent"`), or set the reminder time a few minutes ahead and wait for the scheduler's next pass (every 15 min). The notice shows, with no amount; tapping it opens Reminders (test) or quick add (daily reminder); "Log a spend" opens quick add. Try with the app closed (cold) and in the background (warm).
5. Sign out: the row is gone from `native_push_tokens`. Sign in as someone else on the same phone: the token moves to them.
6. Say no at the question twice (or turn notifications off in Android settings): the row explains and "Open phone settings" opens PennyPlan's settings page.
7. Android › Settings › Apps › PennyPlan › Notifications: one channel, "Reminders".

## Change notes
- **29 Dec 2026 (languages):** `startPush`'s `lang` getter (and so `ensureChannels`/`syncPush`/`turnOn`) now takes any language the web offers (`Lang` from `lib/lang`: EN, PCM, YO, IG, HA). The channel name and the "Log a spend" button come from `pushCopy`, which has English and Pidgin only, so Yoruba, Igbo and Hausa get the English words (`push.test.ts`). Nothing about the token, the install id, what is sent or when changes.

## Testing
`push.test.ts` (registers once per token and again on change, exact body, no-op without project or permission, never asks by itself, not this person's phone, channel before token, offline/no-token calm, nothing logged, on/off, the real `signOut` calls the hook with the session before the server sign-out and the token deletion, failure/401/offline/timeout never stop sign-out, tap routing table, cold + warm once, foreground handler, stop leaves nothing running) · `use-push-work.test.tsx` (gate respected: waits through loading and "/", drops on signed-out/setup/fallback; registers once claimed) · `app-config.test.ts` (`GOOGLE_SERVICES_JSON` only when set, never committed) · `test/screens/settings-push.test.tsx` (row: off/asked/on/off again/blocked → open settings/not ready; per-kind PUSH keeps other channels) · `components/settings/delete-account.test.ts` (no push call after deletion) · `lib/messages-native/push-copy.test.ts` (no figures, names, jargon or blame). The jest stub is `__mocks__/expo-notifications.ts`.

## Related
Root `CLAUDE.md`; `lib/auth/CLAUDE.md` (sign-out order, `setPushUnregister`); API `src/modules/notifications/CLAUDE.md` ("Push to the PennyPlan app", "No amounts in any push"); spec `SPEC_MOBILE_APP_Latest.md` 3.3, 13.1 item 15, 13.2 Permissions.
