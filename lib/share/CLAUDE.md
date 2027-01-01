# share (app) - CLAUDE.md
STRICT: no

> Status: built (M8, 27 Dec 2026). Sharing text into PennyPlan from another app (P5-ShareTarget; spec 4.1 item 10).

## What it does
PennyPlan is in Android's share sheet for **text only** (`app.json` `expo-sharing`: `singleShareMimeTypes: ["text/plain"]`; no pictures or files in v1). A shared bank alert or any message opens quick add on **Paste alert** with the words in (`/add?tab=paste&text=…`, read by `components/add/add-screen.tsx`).

## How
`app/+native-intent.tsx` → `redirectSystemPath` (`incoming.ts`): expo-sharing's `pennyplan://expo-sharing` link → read the first text payload, **clear the payload at once**, cap at 500 characters (the paste box), keep the words → `/incoming`. The widget's `pennyplan://add…` and `pennyplan://budgets?budget=new` go there too, and the business side's `pennyplan://add?side=business&kind=sale[&speak=1]` (→ `/business/add?kind=sale[&speak=1]`, the business Add sheet on Sale, listening with `speak=1`). Every other link passes untouched.
`app/incoming.tsx` (always reachable) waits while the gate is `loading`, then once (`hubStep`): in the app → quick add with the words (or the tapped screen); anywhere else → `/` (the gate's home) with "We kept your message…", and **Home** opens quick add with them later (`use-kept-share.ts`, one line in `components/home/home-screen.tsx`). A widget tap while signed out only opens the app. A widget tap that opens an add screen is first matched to the person's sides (`hrefForSide`, worked out by `SideGo` in `app/incoming.tsx` with `useAppSide`, mounted only in the app): business-only → never the personal quick add (the business Add sheet on Sale, or `/business` when the business is turned off); no business on → the personal quick add instead of the business sheet; it waits for the answer (at most 4 s, then `/`).

## Rules (must)
- The shared words stay on this phone: memory, plus the phone's kv store (`SHARE_KEY`) so a sign-in that restarts the app keeps them. Removed when handed over, or after a day. **Never logged, never in a toast, never sent** by this module (quick add sends them only when the person taps Read).
- Never throw from `redirectSystemPath` (a crash there blocks the app opening).
- Words: `lib/messages-native/share-copy.ts`.

## Files and tests
`incoming.ts` · `use-kept-share.ts` · `app/incoming.tsx` · `app/+native-intent.tsx`. Tests: `incoming.test.ts`, `test/screens/incoming.test.tsx`, `test/screens/home-widget.test.tsx`.
