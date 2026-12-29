/** @jsxImportSource react */
"use no memo";
// The widget library calls these as plain functions to build Android's description (no hooks, no NativeWind, no memo).

import { Appearance } from "react-native";
import { FlexWidget, SvgWidget, TextWidget } from "react-native-android-widget";

import { homeCopy } from "@/lib/messages/copy";
import type { Lang } from "@/lib/messages/messages";
import { widgetCopy } from "@/lib/messages-native/widget-copy";
import { wholeNaira } from "@/components/budgets/budget-logic";
import { formatNaira } from "@/lib/money";

import type { WidgetInput, WidgetSnapshot } from "./snapshot";
import { WIDGET_COLOURS_DARK, WIDGET_RADII, WIDGET_SIZES, WIDGET_TYPE, wc, type WidgetColour, type WidgetScheme } from "./theme";

/**
 * The two home-screen widgets (P5-Widget, spec 4.1 item 10 and 13.1 item 14), drawn from the snapshot only:
 * - `SafeToSpend` (4×2): "Safe to spend today", the figure, "₦… left for the week", "Updated 9:40 am", then
 *   "Log a spend" and the mic. Without a figure: "Open PennyPlan". A figure from an earlier day: no figure, a line to
 *   open the app. No budget: "Set a weekly limit". Amounts hidden (Settings): "Amount hidden", no amount anywhere.
 * - `LogSpend` (2×1): "Log a spend", the same in every state.
 * Taps are links handled by Android itself (`OPEN_URI`, `OPEN_APP`), so a tap never needs the widget's code to run.
 * Never a name on either.
 */
export const SAFE_TO_SPEND_WIDGET = "SafeToSpend";
export const LOG_SPEND_WIDGET = "LogSpend";
export const WIDGET_NAMES = [SAFE_TO_SPEND_WIDGET, LOG_SPEND_WIDGET] as const;

/** app.json `scheme` (widget.test.ts checks they match). */
export const APP_SCHEME = "pennyplan";
export const LINKS = {
  logSpend: `${APP_SCHEME}://add`,
  speak: `${APP_SCHEME}://add?tab=speak`,
  setLimit: `${APP_SCHEME}://budgets?budget=new`,
} as const;

const openUri = (uri: string) => ({ clickAction: "OPEN_URI", clickActionData: { uri } });

type Variant = keyof typeof WIDGET_TYPE;
function Words({ text, variant, colour, scheme, maxLines = 1, ...click }: { text: string; variant: Variant; colour: WidgetColour; scheme: WidgetScheme; maxLines?: number; clickAction?: string; clickActionData?: Record<string, unknown> }) {
  const t = WIDGET_TYPE[variant];
  return <TextWidget text={text} maxLines={maxLines} truncate="END" style={{ fontSize: t.fontSize, lineHeight: t.lineHeight, letterSpacing: t.letterSpacing, fontWeight: t.fontWeight, color: wc(colour, scheme) }} {...click} />;
}

// Lucide's plus and mic (as on the artboard), in a token colour.
const plusSvg = (colour: WidgetColour, scheme: WidgetScheme) => `<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="${wc(colour, scheme)}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12h14M12 5v14"/></svg>`;
const micSvg = (colour: WidgetColour, scheme: WidgetScheme) =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="${wc(colour, scheme)}" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><path d="M12 2a3 3 0 0 0-3 3v7a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3Z"/><path d="M19 10v2a7 7 0 0 1-14 0v-2M12 19v3"/></svg>`;

/** "9:40 am", on the phone's clock. */
export function clockTime(ms: number): string {
  const d = new Date(ms);
  const h = d.getHours();
  return `${h % 12 === 0 ? 12 : h % 12}:${String(d.getMinutes()).padStart(2, "0")} ${h < 12 ? "am" : "pm"}`;
}

const sameDay = (a: number, b: number) => {
  const x = new Date(a);
  const y = new Date(b);
  return x.getFullYear() === y.getFullYear() && x.getMonth() === y.getMonth() && x.getDate() === y.getDate();
};

/** What the 4×2 shows, worked out from the snapshot (pure, so every state is tested without a phone). */
export type SafeView =
  | { state: "open" }
  | { state: "stale"; updated: string }
  | { state: "figure"; amount: string | null; line: string | null; setLimit: boolean; updated: string; hidden: boolean };

export function safeView({ snapshot, hide, lang, now }: WidgetInput): SafeView {
  if (!snapshot) return { state: "open" };
  const updated = widgetCopy(lang).updated(clockTime(snapshot.updatedAt));
  if (!sameDay(snapshot.updatedAt, now)) return { state: "stale", updated };
  return figureView(snapshot, hide, lang, updated);
}

function figureView(s: WidgetSnapshot, hide: boolean, lang: Lang, updated: string): SafeView {
  const copy = homeCopy(lang);
  const setLimit = s.basis !== "budget";
  if (hide) return { state: "figure", amount: null, line: null, setLimit, updated, hidden: true };
  // Whole naira, rounded DOWN, exactly as Home and Budgets show the daily figure: never kobo, never a little more than there is.
  const amount = s.leftTodayKobo !== null ? formatNaira(wholeNaira(s.leftTodayKobo)) : null;
  const line = s.remainingKobo !== null && !setLimit ? copy.leftFor(formatNaira(s.remainingKobo), s.period, s.daysLeft) : null;
  return { state: "figure", amount, line, setLimit, updated, hidden: false };
}

function Buttons({ lang, scheme }: { lang: Lang; scheme: WidgetScheme }) {
  const w = widgetCopy(lang);
  return (
    <FlexWidget style={{ flexDirection: "row", width: "match_parent", flexGap: 8 }}>
      <FlexWidget
        {...openUri(LINKS.logSpend)}
        accessibilityLabel={w.logSpend}
        style={{ flex: 1, height: WIDGET_SIZES.touch, borderRadius: WIDGET_RADII["pp-md"], backgroundColor: wc("brand", scheme), flexDirection: "row", alignItems: "center", justifyContent: "center", flexGap: 8 }}
      >
        <SvgWidget svg={plusSvg("on-brand", scheme)} style={{ width: 22, height: 22 }} />
        <Words scheme={scheme} text={w.logSpend} variant="label-lg" colour="on-brand" />
      </FlexWidget>
      <FlexWidget
        {...openUri(LINKS.speak)}
        accessibilityLabel={w.speakSpend}
        style={{ width: WIDGET_SIZES.touch, height: WIDGET_SIZES.touch, borderRadius: WIDGET_RADII["pp-md"], backgroundColor: wc("brand-container", scheme), alignItems: "center", justifyContent: "center" }}
      >
        <SvgWidget svg={micSvg("on-brand-container", scheme)} style={{ width: 22, height: 22 }} />
      </FlexWidget>
    </FlexWidget>
  );
}

/** The card's 1 dp outline in dark (P5-Widget-Dark); none in light. */
const outline = (scheme: WidgetScheme) => (scheme === "dark" ? ({ borderWidth: 1, borderColor: WIDGET_COLOURS_DARK.outline } as const) : {});

const card = (scheme: WidgetScheme) =>
  ({ width: "match_parent", height: "match_parent", backgroundColor: wc("hero", scheme), borderRadius: WIDGET_RADII["pp-xl"], padding: WIDGET_SIZES.gutter, flexDirection: "column", ...outline(scheme) }) as const;

/** The 4×2: safe to spend today. */
export function SafeToSpendWidget({ scheme = "light", ...input }: WidgetInput & { scheme?: WidgetScheme }) {
  const w = widgetCopy(input.lang);
  const copy = homeCopy(input.lang);
  const view = safeView(input);

  if (view.state === "open") {
    return (
      <FlexWidget clickAction="OPEN_APP" accessibilityLabel={w.openAction} style={{ ...card(scheme), justifyContent: "space-between" }}>
        <FlexWidget style={{ flexDirection: "column", width: "match_parent" }}>
          <Words scheme={scheme} text={w.openTitle} variant="title-md" colour="on-hero" />
          <Words scheme={scheme} text={w.openBody} variant="body-sm" colour="brand-on-dark" maxLines={2} />
        </FlexWidget>
        <FlexWidget clickAction="OPEN_APP" style={{ width: "match_parent", height: WIDGET_SIZES.touch, borderRadius: WIDGET_RADII["pp-md"], backgroundColor: wc("brand", scheme), alignItems: "center", justifyContent: "center" }}>
          <Words scheme={scheme} text={w.openAction} variant="label-lg" colour="on-brand" />
        </FlexWidget>
      </FlexWidget>
    );
  }

  return (
    <FlexWidget clickAction="OPEN_APP" style={{ ...card(scheme), justifyContent: "space-between" }}>
      <FlexWidget style={{ flexDirection: "column", width: "match_parent" }}>
        <FlexWidget style={{ flexDirection: "row", width: "match_parent", alignItems: "center", justifyContent: "space-between" }}>
          <Words scheme={scheme} text={copy.safeOverline.toUpperCase()} variant="overline" colour="on-hero" />
          <Words scheme={scheme} text={view.updated} variant="label-sm" colour="outline-strong" />
        </FlexWidget>
        {view.state === "stale" ? (
          <Words scheme={scheme} text={w.staleBody} variant="body-sm" colour="brand-on-dark" maxLines={2} />
        ) : (
          <FlexWidget style={{ flexDirection: "column", width: "match_parent" }}>
            {view.hidden ? <Words scheme={scheme} text={w.amountHidden} variant="title-md" colour="on-hero" /> : view.amount ? <Words scheme={scheme} text={view.amount} variant="amount-hero" colour="on-hero" /> : null}
            {view.line ? <Words scheme={scheme} text={view.line} variant="body-sm" colour="brand-on-dark" /> : null}
            {view.setLimit ? <Words scheme={scheme} text={copy.setLimit} variant="label-lg" colour="brand-on-dark" {...openUri(LINKS.setLimit)} /> : null}
          </FlexWidget>
        )}
      </FlexWidget>
      <Buttons lang={input.lang} scheme={scheme} />
    </FlexWidget>
  );
}

/** The 2×1: "Log a spend". */
export function LogSpendWidget({ lang, scheme = "light" }: Pick<WidgetInput, "lang"> & { scheme?: WidgetScheme }) {
  const w = widgetCopy(lang);
  return (
    <FlexWidget
      {...openUri(LINKS.logSpend)}
      accessibilityLabel={w.logSpend}
      style={{ width: "match_parent", height: "match_parent", backgroundColor: wc("hero", scheme), borderRadius: WIDGET_RADII["pp-xl"], paddingHorizontal: 14, flexDirection: "row", alignItems: "center", flexGap: 10, ...outline(scheme) }}
    >
      <FlexWidget style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: wc("brand", scheme), alignItems: "center", justifyContent: "center" }}>
        <SvgWidget svg={plusSvg("on-brand", scheme)} style={{ width: 22, height: 22 }} />
      </FlexWidget>
      <Words scheme={scheme} text={w.logSpend} variant="label-lg" colour="on-hero" maxLines={2} />
    </FlexWidget>
  );
}

/**
 * The theme to draw in: the one the phone reports now (with the app closed, the phone's own setting). Android does not
 * redraw a widget when the phone's theme changes; it follows at its next redraw (the app opening, or the timer).
 */
export function widgetScheme(): WidgetScheme {
  try {
    return Appearance.getColorScheme() === "dark" ? "dark" : "light";
  } catch {
    return "light";
  }
}

/** The widget named `name`, drawn from `input`. An unknown name draws the 2×1 (it needs no data). */
export function widgetFor(name: string, input: WidgetInput, scheme: WidgetScheme = widgetScheme()) {
  return name === SAFE_TO_SPEND_WIDGET ? <SafeToSpendWidget {...input} scheme={scheme} /> : <LogSpendWidget lang={input.lang} scheme={scheme} />;
}
