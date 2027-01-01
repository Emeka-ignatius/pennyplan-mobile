# pennyplan-mobile - CLAUDE.md
STRICT: no

## What this repo is
The **PennyPlan Android app** (Expo, React Native): the native half of PennyPlan v2, a non-custodial expense diary for people with low and irregular incomes. Android first, on the Play Store; iPhone later from the same code. Plan and scope: `../penny-plan/docs/v2/SPEC_MOBILE_APP_Latest.md`.

## The non-custodial rule (hard)
PennyPlan **never holds, moves, collects, saves or lends money**. The app records money only, and no screen, word or store listing may imply otherwise. A task that would change this is stopped and raised at PRD review, not built.

## What lives where
| This repo (`pennyplan-mobile`) | `penny-plan` (web) | `penny-plan-backend` (API) |
| --- | --- | --- |
| Expo app: screens, SQLite outbox, generated API client, widget, share target, push | Next.js PWA | API, workers, Prisma, OpenAPI spec |

- **The API contract is the boundary.** Types come from the API's OpenAPI spec via `pnpm api:generate`. Never hand-write or hand-copy a request/response type.
- **One repo at a time.** Never edit the web or API repo from here. If a change needs the API, the API change ships first and this repo's change follows as a separate task.
- The app calls the API **directly** (no proxy) at `EXPO_PUBLIC_API_URL`; every path is under `/v1`.
- **Shared code is copied, never imported** (decision D5): see "Shared copies" below.

## Stack
Expo SDK 58 (managed workflow, Continuous Native Generation, new architecture, Hermes), React Native 0.88, React 19, **Expo Router**, TypeScript strict, **NativeWind 4** (Tailwind 3) for styling, **TanStack Query** for server state, `expo-sqlite` for the diary and outbox (M6), `expo-secure-store` for the sign-in token (M5), `@react-native-google-signin/google-signin` for Google (M5). Jest (`jest-expo`). pnpm 10 with `node-linker=hoisted`.

Expo changes a lot between SDKs: before using an Expo or React Native API, check the docs for SDK 58 (`npx @expo/agent-cli docs:search <query>`, or `https://docs.expo.dev/versions/v58.0.0/`), not memory. Add Expo packages at the SDK's version (`npx expo install <pkg>`, or the version in `expo/bundledNativeModules.json`). Never create or edit `android/` or `ios/` by hand; they are generated (and git-ignored). Configure native behaviour in `app.json` and config plugins.

## Commands
```bash
pnpm install
pnpm start               # Metro dev server
pnpm android             # build and run on the Android emulator (npx expo run:android)
pnpm lint && pnpm typecheck && pnpm test
pnpm api:generate        # regenerate lib/api/schema.d.ts from the API's openapi.json
pnpm shared:check        # copies vs manifest, and vs ../penny-plan and ../penny-plan-backend when present
pnpm shared:pull         # re-copy shared files from their source on purpose, and rewrite the manifest
npx expo export --platform android   # proves the bundle compiles
```
`pnpm api:generate` reads `../penny-plan-backend/openapi/openapi.json` by default; set `OPENAPI_SOURCE` to a path or URL to override. Do not run EAS builds or log in to Expo from an agent; the owner sets up the Expo account.

## Experience (hard rules, the same as the web)
Every detail is part of the product: error wording, button states, empty screens.
- **Words:** every user-facing word comes from `lib/messages` (`messages.ts` for problems, `copy.ts` and the `*-copy.ts` files for everything else). Never write user-facing text inline. Tests ban jargon (kobo, token, API, status codes) and blame (invalid, wrong, failed, error). Say what happened, then what to do. Reassure when true: "saved on your phone" is a good state.
- **Languages (owner decision 29 Dec 2026, replaces spec 13.3's "English and Pidgin only"):** the app offers exactly what the web's picker offers (`lib/i18n/languages.ts`, copied: today English, plus Pidgin, Igbo, Yoruba and Hausa as `beta`), in the same order, with the web's beta note, and the web's rule **per line**: a line shows in the language only when the web's language file has it `reviewed` (or `community` and not critical) and not stale; a `draft`, stale or missing line shows English. Never a key or a blank. The one door is `lib/lang`: `Lang` (= the API's `language` value, sent as is), `langOf()` for what `/v1/me` or the phone stored, and `lib/lang/words.ts` (`homeCopy(lang)`, `settingsCopy(lang)`, `onboardingWords`… = the web's copy through its language files). Screens import `friendlyError`/`Lang` from `@/lib/lang/messages` and `homeCopy`/`settingsCopy` from `@/lib/lang/words`, never `lib/messages/messages`, `copy` or `settings-copy` directly (their `Lang` is English/Pidgin only). Mobile-only words (`lib/messages-native`) exist in English and Pidgin; every other language reads them in English. **Never write or machine-translate a Yoruba, Igbo or Hausa line into the app**: the owner reviews every line on the web, and it reaches the app through `pnpm shared:pull`.
- **Money:** integer **kobo**, never a float. People type and read naira; never show kobo. Convert and format with `lib/money.ts` only.
- **Never lose what a person typed.** A failed read or save keeps the box filled. Closing a sheet keeps the draft. Undo beats "Are you sure?".
- **Buttons:** at least 48 px tall (a 36 px chip gets `hitSlop` to a 48 px target), a visible busy state ("Saving…") and disabled while busy, labelled by what they do.
- **Offline is normal, not an alarm.** Logging works with no signal; show calm status, not red errors. Sign-in expiry keeps the outbox and offers one clear "Sign in" button.
- **Low-end phones are the target:** a 2 GB-RAM Android on 3G. Check the install size and cold start before adding a dependency; prefer small libraries; no animation that blocks interaction. Test on a real cheap phone, not only the emulator.
- **Pidgin lines** in `lib/messages-native` (`PCM`) are a first pass and need a native speaker's review before launch. Where the web's Pidgin file has no line for a business, statement or debts key, the mobile first pass is laid under it (`underWebLines`): a reviewed web line always wins.

## Design system
- `../penny-plan/DESIGN.md` is the **single source of truth** for all UI: colours, type, spacing, components, sheets vs pages, copy and states. Read it before building or changing any component or screen.
- The screens are drawn at 360 × 800 in `../penny-plan/docs/v2/mobile-design/*.dc.html`. Build each screen from its artboard. **Where an artboard and DESIGN.md disagree, DESIGN.md wins** (and the artboard gets fixed).
- Tokens live in `theme/tokens.js` (mirroring DESIGN.md and the web's `app/globals.css`), and reach NativeWind through `tailwind.config.js`. Class names match the web: `bg-pp-brand`, `text-pp-ink`, `text-body-md`, `rounded-pp-md`, `h-touch`. `pnpm shared:check` fails if a colour drifts from the web.
- Use tokens only; never hard-code hex values, font sizes or radii in a screen. If a need isn't covered, propose an addition to DESIGN.md first instead of inventing a value.
- **Light and dark (DESIGN.md "Dark mode").** Every `pp-*` colour is a CSS variable (`tailwind.config.js`, values in `theme/tokens.js` `colors` / `darkColors`), so classes switch by themselves; never branch on the theme for a class. A colour worked out in JS (icon `color`, SVG `fill`, a switch, a chart bar, an inline `backgroundColor`) comes from `usePalette()` (`theme/palette.ts`): lint bans importing `colour`/`tint` from `theme/colors` in `app/` and `components/`. Text boxes use `border-pp-input-border` (cards and dividers keep `outline`); bar charts' plain bars use `chart-bar`. Every selected option has `border border-pp-selected-border` (see-through in light, #94A3B8 in dark) and, in dark, a navy fill with on-navy words; an unselected chip carries a 1px border too (transparent, `outline` in dark) so choosing does not shift the row. Use `dark:` only for what DESIGN.md's dark rules add (the hero card's 1px outline, the navy fill of a selected option, the coin stack). No `/NN` opacity modifier on a `pp-*` colour (it draws nothing): use `tint()`. Shadows are variables too and vanish in dark. The first-run stage screens are drawn the same in both themes: `StageScreen`, `onboarding/first.tsx` and the splash wrap themselves in `LightScope` (`theme/scope.tsx`). Settings › Appearance (System · Light · Dark) is `lib/theme/appearance.ts`, kept in the phone's kv store and applied before the first frame by `lib/theme/boot.ts` (the first import in `index.js`). Android's navigation bar follows the theme through `lib/theme/navigation-bar.tsx` (`<SystemNavigationBar buttons>`: `AppTheme` sets dark buttons on light and light on dark; the stage screens and splash ask for light). Edge-to-edge means the bar has no colour of its own (SDK 58's `expo-navigation-bar` has no background setting): it shows the screen's own bottom (the bottom nav's `surface`, which pads by the inset), and the buttons' style shows only with three-button navigation and the plugin's `enforceContrast: false` (app.json). **It needs a new build:** a build made before `expo-navigation-bar` was added has no native module, so the package is only loaded after `requireOptionalNativeModule("ExpoNavigationBar")` finds it, and otherwise nothing happens (never import `expo-navigation-bar` directly).
- **Use the base components (M4), never raw React Native text:** `components/ui` (Text, Button, TextField, Chip, Card, ListRow, Switch, Skeleton, Divider, Sheet + `useSheetDraft`, Toast via `useToast`, DateField and TimeField (Android's own dialog; helpers in `date-time.ts`), icons) and `components/pp` (AmountKeypad + `useAmountKeypad`, EntryRow, CategoryTile, ChannelBadge, AppHeader, BottomNav, StageScreen). Lint bans `Text`/`TextInput` from `react-native` in `app/` and `components/pp/`, hex colours and raw `fontSize`/`borderRadius` numbers. See them all at `/dev/gallery` in a development build.
- **Fonts:** Inter, one file per weight (`font-inter`, `-semibold`, `-bold`, `-extrabold`); `<Text variant>` picks the right one and tabular figures for amounts. NativeWind runs with `inlineRem: 16`, so Tailwind's scale is the web's (`p-4` = 16 px).
- **Unconfirmed spec 13.1 answers** (toast times, keypad layout and "k", sheet drafts, chip target, delete style, the stage button colour, the business-only nav) live in `components/ui/pending-decisions.ts`; change them there only.
- **Mobile-only words** the web copy lacks go in `lib/messages-native/` (never edit `lib/messages`), to move to the web later.
- Tailwind scans `app`, `components` and `lib`. A new top-level folder with classes in it must be added to `tailwind.config.js` `content`, or its styles silently disappear.

## Data layer (how the app talks to the API)
One path, always: **component → `lib/queries/<domain>.ts` → `lib/query/api.ts` → `EXPO_PUBLIC_API_URL/v1/...` → the API.**
- `lib/api` is the generated client only (strict). `lib/query/api.ts` is the one shared `api` instance plus `unwrap()`, which returns the data or throws an `ApiProblem` (a lost connection becomes `offline: true`). It adds `x-signup-source: android-app` to every call, and the sign-in header through `authHeaders()` (filled in by M5). `lib/query/keys.ts` holds every query key (same names as the web).
- Each endpoint is wrapped **once**, in `lib/queries/<domain>.ts` (a hook for reads, a plain function for writes). **Components never call `api.GET/POST` themselves.**
- Anything computed from entries lives under the `derived` key; after a send, one `invalidateQueries({ queryKey: keys.derived })` refreshes all of it.
- Writes that create or change entries and debts go through the offline outbox (`lib/offline-sync`, M6), never straight to the API from a screen.

## Shared copies (decision D5)
`messages`, `i18n`, `money`, the debt and business maths mirrors and the fixtures are **copied byte-identical** from the web and API repos, with their tests. `shared-manifest.json` lists each file, its source and its SHA-256.
- **Never edit a copied file here.** `test/shared-copies.test.ts` fails if one changes; `pnpm shared:check` also fails if the source moved on.
- To take a newer version: the change lands in the source repo first, then `pnpm shared:pull` here, in a commit that says so. To share a new file, add it to `SHARED` in `scripts/shared-check.mjs` and pull.
- The copied tests are the web's Vitest files, unchanged; Jest runs them through `test/vitest-shim.ts`.
- `.gitattributes` keeps the copies' line endings exactly as taken. Never reformat them.
- Never edit a published fixture; a new version is a new `*.v2.json` in the source repo.

## Nested CLAUDE.md files (read the nearest one before editing; it overrides this file)
| File | Strict | Governs |
| --- | --- | --- |
| `lib/offline-sync/CLAUDE.md` | yes | **Built (M6).** SQLite store and outbox, with the same rules and tests as the web's `lib/offline-sync/CLAUDE.md`: client UUID written before any network call, survives crash and force-quit, never drops an unsynced entry, debts before entries, a different person gets their own parked store, business entries always send both business fields |
| `lib/api/CLAUDE.md` | yes | Generated API client only |
| `lib/push/CLAUDE.md` | yes | **Built (M9).** Expo push: the token and install id in secure storage only (personal data, never logged), PUT/DELETE `/v1/push/devices`, the `reminders` channel before any token, permission only from a tap in Settings › Reminders, unregister in sign-out's hook, tap routing behind the gate, `google-services.json` from `GOOGLE_SERVICES_JSON`, owner steps |
| `lib/widget/CLAUDE.md` | no | **Built (M8).** The two home-screen widgets: drawn from a snapshot the last Home opened writes (personal or business side; no network, never a name, not the business name either), cleared on sign-out, hide-amounts switch, the figure kept off the lock screen; `package.json` main is `index.js` (registers the widget task handler) |
| `lib/share/CLAUDE.md` | no | **Built (M8).** Text shared into PennyPlan → quick add on Paste alert, through `app/+native-intent.tsx` and `/incoming` (waits for the gate; words kept on the phone until the person is in) |
| `lib/auth/CLAUDE.md` | yes | **Built (M5).** Sign-in (Google account sheet, email link via App Links), the session token in `expo-secure-store` only (from `set-auth-token` only), the Bearer header, 401 → "Please sign in" with the outbox kept, sign-out order, the version check, and the routing gate |

## Project structure (Expo Router)
```
app/                 routes only (every file is a screen; _layout.tsx defines navigators)
components/          shared UI (design-system agent, M4)
lib/
  api/               generated client (strict)
  query/             shared api instance, unwrap, ApiProblem, keys, QueryClient
  queries/           one wrapper per endpoint (me.ts is the example)
  messages/ i18n/    copied words (never edit)
  lang/              the person's language: Lang, langOf, the picker list, the web's copy in a language (words.ts)
  money.ts debts/ business/ tour/   copied logic (never edit)
  offline-sync/      SQLite outbox (strict, M6)
theme/tokens.js      design tokens for NativeWind
test/                fixtures (copied), shared-copy checks, the Vitest shim
scripts/             api:generate, shared:check / shared:pull
```

## Routes (Expo Router, M5)
The root layout (`app/_layout.tsx`) works out a **gate** (`lib/auth/gate.ts`) and `components/shell/guarded-stack.tsx` offers only the routes it allows (`Stack.Protected`). When the route on screen stops being allowed, Expo Router goes to `/` (`app/index.tsx`), which redirects to the gate's home. Never navigate to sign-in or the tabs by hand after a sign-in or sign-out: change the session and the gate moves.

| URL | File | Shown when (gate) | Owner |
| --- | --- | --- | --- |
| `/` | `app/index.tsx` | always: splash while loading, else redirect (only while "/" is on screen). Cold start from the launcher plays the splash intro first (≈1.9 s, tap skips, none under reduced motion or when a link/notification opened the app): `lib/shell/intro.ts` | M5 |
| `/sign-in` | `app/(auth)/sign-in/index.tsx` | signed-out, expired | M5 |
| `/sign-in/check-email?email=` | `app/(auth)/sign-in/check-email.tsx` | signed-out, expired | M5 |
| `/sign-in/confirm?token=` | `app/(auth)/sign-in/confirm.tsx` (the App Link target) | signed-out, expired, loading | M5 |
| `/sign-in/finishing` | `app/(auth)/sign-in/finishing.tsx` | finishing (token kept, `/v1/me` not answered yet) | M5 |
| `/auth/callback` | `app/auth/callback.tsx` | always (the link opened in a browser) | M5 |
| `/session-expired` | `app/(system)/session-expired.tsx` | expired | M5 |
| `/update-required` | `app/(system)/update-required.tsx` | update-required | M5 |
| `/phone-fallback` | `app/(system)/phone-fallback.tsx` | phone-fallback (`claimPhone` said "mismatch") | M5 |
| `/onboarding` | `app/onboarding/` (own `_layout`) | onboarding (`/v1/me`: no `onboardedAt`, no income pattern) | onboarding agent |
| `/home` `/activity` `/insights` `/budgets` | `app/(app)/(tabs)/<tab>/` (each its own `_layout` Stack) | app | each tab's screen agent |
| `/add` | `app/(app)/add/` (modal) | app | quick-add agent |
| `/settings` | `app/(app)/settings/` | app | Settings agent |
| `/incoming` | `app/incoming.tsx` | always (a share or widget tap waits here for the gate) | M8 |
| `/dev/gallery` | `app/dev/gallery.tsx` | always (dev builds) | M4 |

**For screen agents:**
- Work only inside your folder. Add screens there (`activity/[id].tsx`, …); a new folder under `app/(app)/` (e.g. `debts/`) is a full screen above the tabs and needs no change to any shared file. The tabs layout (`app/(app)/(tabs)/_layout.tsx`) draws `AppHeader` and `BottomNav`; don't draw them again.
- Who is signed in: `useSession()` / `getUserId()` from `lib/auth/session.ts` (synchronous). The diary: `getDb()` from `lib/offline-sync/runtime.ts`; it is already claimed for this person when your screen shows. Sync mark, pending and refused counts: `usePhone()` from `lib/auth/phone.ts` (the tab frames pass `refused` and `syncPressFor` from `components/shell/sync-press.ts` to `AppHeader`). The person: `useMe()` from `lib/queries/me.ts`.
- After ANY write to the diary (`createEntry`, `editEntry`, `removeEntry`, `restoreEntry`, debt functions): `void requestSync()` from `lib/auth/phone.ts` (moves the pending count, starts a send when it can; never `sendNow`). Derived numbers refresh by themselves after a sync. Category/channel names that work offline: `useCategoryNames()` / `useAccountNames()` from `lib/queries/lookups.ts`.
- Sign out (Settings): `const { signOut, busy } = useSignOut(lang)` from `lib/auth/use-sign-out.ts` (it asks before signing out with unsent work), or `signOut({ db, confirmUnsent, queryClient })` from `lib/auth/sign-out.ts` with your own dialog.
- Onboarding: when setup is done, `invalidateQueries({ queryKey: keys.me })`; the gate then moves to the tabs.
- Push (M9, built): `lib/push` (STRICT) starts in the root layout and gives sign-out its hook; never ask for notification permission from your screen (only Settings › Reminders does, from a tap), and never build a notice's text on the phone.
- Share target and widget (M8, built): links from outside (`pennyplan://add…`, shared text) go through `app/+native-intent.tsx` → `/incoming`; never add another `+native-intent`. Home's two M8 lines (`useWidgetSnapshot`, `useKeptShare`) stay where they are.
- Each layout exports `ErrorBoundary` (`components/shell/route-error.tsx`); export one from your screen if it needs its own.

## Related
Spec: `../penny-plan/docs/v2/SPEC_MOBILE_APP_Latest.md`. Web rules: `../penny-plan/CLAUDE.md`. API conventions and the contract: `../penny-plan-backend/CLAUDE.md`.
