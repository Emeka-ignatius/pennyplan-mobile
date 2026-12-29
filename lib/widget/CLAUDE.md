# widget (app) - CLAUDE.md
STRICT: no

> Status: built (M8, 27 Dec 2026). The two Android home-screen widgets (P5-Widget; spec 4.1 item 10, 13.1 items 14 and 15).

## What it is
- `SafeToSpend` (4×2): "Safe to spend today", the figure, "₦… left for the week", "Updated 9:40 am", **Log a spend** (`pennyplan://add`) and the mic (`pennyplan://add?tab=speak`). States: no figure kept ("Open PennyPlan"), a figure from an earlier day (no figure, "Open PennyPlan to see today's figure"), no budget ("Set a weekly limit" → `pennyplan://budgets?budget=new`), amounts hidden ("Amount hidden").
- `LogSpend` (2×1): **Log a spend**, the same in every state.
- Library: `react-native-android-widget` (owner's choice), configured in `app.json`. Taps are `OPEN_URI`/`OPEN_APP` links Android opens itself; they reach Expo Router through `app/+native-intent.tsx` → `/incoming`, which waits for the gate (lib/share).

## Rules (must)
- The widget draws from the **snapshot only** (`snapshot.ts`, the phone's kv store): no network, no diary read, no sign-in token in the background. Home writes it when it has a figure (`use-widget-snapshot.ts`, one line in `components/home/home-screen.tsx`), only when it changed, then `refreshWidgets()`.
- The snapshot holds the Safe-to-Spend Card's figures, the owner's id and the time. **Never a name**, an email or an entry.
- It is removed when the person signs out, the session ends, or someone else signs in (`session-watch.ts`, through lib/auth's public `subscribeSession`; started as the app starts by `app/+native-intent.tsx`, and by Home).
- `SafeToSpend` opts out of the lock screen (`widgetCategory: home_screen|not_keyguard`): notifications never show amounts on a locked phone, and neither does the widget.
- Settings › "Hide amounts on the widget" (`HIDE_KEY`) shows "Amount hidden" and no amount anywhere.
- Words: `lib/messages-native/widget-copy.ts` plus the web's `homeCopy`. Drawn in the last language the app knew (`LANG_KEY`).
- Colours, radii, type: `theme.ts` only, each a `theme/tokens.js` value under its token name (`theme.test.ts`). System font: Inter would need a second copy of its files (~300 KB a weight).

## Owner/lead step (not done from here)
- **`package.json` `"main"` is `"index.js"`.** `index.js` starts the app the same way as `expo-router/entry` and registers the task handler that Android runs with the app closed (adding, resizing, the 3-hour timer). Never point `"main"` back at `expo-router/entry`, or a widget added to the home screen stays blank until the app is opened.

## Files
`kv.ts` (the phone's key-value store, never throws) · `snapshot.ts` · `views.tsx` (both widgets, `safeView`, `LINKS`) · `task-handler.ts` · `update.ts` (`refreshWidgets`) · `session-watch.ts` · `use-widget-snapshot.ts` (Home) · `theme.ts`. Tests: `widget.test.tsx`, `theme.test.ts`, `test/screens/home-widget.test.tsx`; the library's own `buildWidgetTree` checks the real description (`__mocks__/react-native-android-widget.ts` fakes only the native calls).

## Dark (P5-Widget-Dark)
The widgets draw in the theme the phone reports when they are drawn (`widgetScheme()` in `views.tsx`): in dark the Deep Blue card keeps its white words and gains a 1 dp `#1E2A3D` outline, and the buttons take the dark orange and container (`WIDGET_COLOURS_DARK` in `theme.ts`, checked against `theme/tokens.js` `darkColors`). Android does not redraw a widget when the phone changes theme; it follows at the next redraw (the app opening, or the timer).
