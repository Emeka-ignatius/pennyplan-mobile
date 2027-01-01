# widget (app) - CLAUDE.md
STRICT: no

> Status: built (M8, 27 Dec 2026); business side added 31 Dec 2026. The two Android home-screen widgets (P5-Widget; spec 4.1 item 10, 13.1 items 14 and 15).

## What it is
- `SafeToSpend` (4×2): "Safe to spend today", the figure, "₦… left for the week", "Updated 9:40 am", **Log a spend** (`pennyplan://add`) and the mic (`pennyplan://add?tab=speak`). States: no figure kept ("Open PennyPlan"), a figure from an earlier day (no figure, "Open PennyPlan to see today's figure"), no budget ("Set a weekly limit" → `pennyplan://budgets?budget=new`), amounts hidden ("Amount hidden").
- `LogSpend` (2×1): **Log a spend**, the same in every state (personal side).
- **Business side** (no artboard: the same card, type, colours and layout, business words): `SafeToSpend` says "Sold today", the figure in Business Home's money format (`formatNaira`, e.g. ₦93,347.50), "Profit this month: ₦…" (a loss: "Profit this month: Under by ₦…"), "Updated 9:40 am", **Log a sale** (`pennyplan://add?side=business&kind=sale`) and the mic (`…&speak=1`). States: no snapshot ("Open PennyPlan", the same for both sides: the side isn't known), figures from an earlier day (no figure, "Open PennyPlan to see today's sales"), amounts hidden ("Amount hidden", no amount anywhere). `LogSpend` says **Log a sale** with the same link, in every state, while the kept snapshot is business.
- **Which side it shows:** the side of the kept snapshot. Personal-only: personal (the Business Home never shows). Business-only: business (the personal Home never shows). Both sides: **the side whose Home was opened last**. Each Home writes only while it is the screen in front (`useScreenFocused`, `screen-focus.ts`), because the personal Home stays mounted under the Business Home; the latest write wins.
- Library: `react-native-android-widget` (owner's choice), configured in `app.json`. Taps are `OPEN_URI`/`OPEN_APP` links Android opens itself; they reach Expo Router through `app/+native-intent.tsx` → `/incoming`, which waits for the gate (lib/share).

## Rules (must)
- The widget draws from the **snapshot only** (`snapshot.ts`, the phone's kv store): no network, no diary read, no sign-in token in the background. Home writes it when it has a figure (`useWidgetSnapshot`, one line in `components/home/home-screen.tsx`); the Business Home writes the business one (`useBusinessWidgetSnapshot`, one line in `components/business/business-home.tsx`, only while the business is on and its figures are worked out). Only when it changed, then `refreshWidgets()`.
- The snapshot holds figures, the side, the owner's id and the time only. Personal (`v: 1`, no `side`): the Safe-to-Spend Card's figures. Business (`v: 2`, `side: "business"`): `soldTodayKobo` (Business Home's "Today · sold", entries still in the outbox counted) and `profitMonthKobo` (its "Profit this month"). **Never a name** (not the person's, **not the business's**), an email, an entry or an item name.
- Versions: an old `v: 1` snapshot (no `side`) reads as personal; an app from before the business side reads only `v: 1`, so it ignores a business snapshot ("Open PennyPlan"). Anything that doesn't check out reads as no snapshot. Never reuse `v: 1` for another shape.
- It is removed when the person signs out, the session ends, or someone else signs in (`session-watch.ts`, through lib/auth's public `subscribeSession`; started as the app starts by `app/+native-intent.tsx`, and by Home).
- `SafeToSpend` opts out of the lock screen (`widgetCategory: home_screen|not_keyguard`): notifications never show amounts on a locked phone, and neither does the widget.
- Settings › "Hide amounts on the widget" (`HIDE_KEY`) shows "Amount hidden" and no amount anywhere, on both sides.
- Links: a widget tap goes through `/incoming`, which matches it to the person's sides (`hrefForSide` in lib/share/incoming.ts): a business-only person never lands on the personal quick add (an old "Log a spend" widget opens the business Add sheet on Sale; a turned-off business opens `/business`), and someone without a business on never lands on the business Add sheet (it opens quick add).
- Words: `lib/messages-native/widget-copy.ts` plus the web's `homeCopy`; the business side's "Profit this month" and "Under by ₦…" come from `businessScreenCopy`/`businessNativeCopy`, as on Business Home. Drawn in the last language the app knew (`LANG_KEY`, written by both Homes). The business Pidgin lines are a draft first pass.
- Colours, radii, type: `theme.ts` only, each a `theme/tokens.js` value under its token name (`theme.test.ts`). System font: Inter would need a second copy of its files (~300 KB a weight).

## Owner/lead step (not done from here)
- **`package.json` `"main"` is `"index.js"`.** `index.js` starts the app the same way as `expo-router/entry` and registers the task handler that Android runs with the app closed (adding, resizing, the 3-hour timer). Never point `"main"` back at `expo-router/entry`, or a widget added to the home screen stays blank until the app is opened.

## Files
`kv.ts` (the phone's key-value store, never throws) · `snapshot.ts` (both kinds, `sideOf`) · `views.tsx` (both widgets, both sides, `safeView`, `LINKS`) · `task-handler.ts` · `update.ts` (`refreshWidgets`) · `session-watch.ts` · `use-widget-snapshot.ts` (both Homes) · `screen-focus.ts` (`useScreenFocused`) · `theme.ts`. Tests: `widget.test.tsx`, `theme.test.ts`, `test/screens/home-widget.test.tsx`, `test/screens/business-home-widget.test.tsx`, `test/screens/incoming.test.tsx` (the links); the library's own `buildWidgetTree` checks the real description (`__mocks__/react-native-android-widget.ts` fakes only the native calls).

## Dark (P5-Widget-Dark)
The widgets draw in the theme the phone reports when they are drawn (`widgetScheme()` in `views.tsx`): in dark the Deep Blue card keeps its white words and gains a 1 dp `#1E2A3D` outline, and the buttons take the dark orange and container (`WIDGET_COLOURS_DARK` in `theme.ts`, checked against `theme/tokens.js` `darkColors`). Android does not redraw a widget when the phone changes theme; it follows at the next redraw (the app opening, or the timer).
