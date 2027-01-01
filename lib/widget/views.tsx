/** @jsxImportSource react */
"use no memo";
// The widget library calls these as plain functions to build Android's description (no hooks, no NativeWind, no memo).

import { Appearance } from "react-native";
import { FlexWidget, SvgWidget, TextWidget } from "react-native-android-widget";

import { homeCopy } from "@/lib/lang/words";
import type { Lang } from "@/lib/lang/messages";
import { businessNativeCopy } from "@/lib/messages-native/business-copy";
import { businessScreenCopy } from "@/lib/messages-native/business-screens-copy";
import { widgetCopy } from "@/lib/messages-native/widget-copy";
import { wholeNaira } from "@/components/budgets/budget-logic";
import { formatNaira } from "@/lib/money";

import { sideOf, type BusinessSnapshot, type PersonalSnapshot, type WidgetInput, type WidgetSide } from "./snapshot";
import { WIDGET_COLOURS_DARK, WIDGET_RADII, WIDGET_SIZES, WIDGET_TYPE, wc, type WidgetColour, type WidgetScheme } from "./theme";

/**
 * The two home-screen widgets (P5-Widget, spec 4.1 item 10 and 13.1 item 14), drawn from the snapshot only:
 * - `SafeToSpend` (4×2): "Safe to spend today", the figure, "₦… left for the week", "Updated 9:40 am", then
 *   "Log a spend" and the mic. Without a figure: "Open PennyPlan". A figure from an earlier day: no figure, a line to
 *   open the app. No budget: "Set a weekly limit". Amounts hidden (Settings): "Amount hidden", no amount anywhere.
 * - `LogSpend` (2×1): "Log a spend", the same in every state.
 * Business side (the kept snapshot is the Business Home's): the 4×2 says "Sold today", the figure, "Profit this month: ₦…",
 * "Updated 9:40 am", then "Log a sale" and the mic; the 2×1 says "Log a sale". Same card, type and colours.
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
  /** the business Add sheet on Sale (lib/share/incoming.ts `widgetTarget`) */
  logSale: `${APP_SCHEME}://add?side=business&kind=sale`,
  /** the business Add sheet on Sale, listening */
  speakSale: `${APP_SCHEME}://add?side=business&kind=sale&speak=1`,
} as const;

/** The main button's words, link and the mic's link and label, for a side. */
function actionsFor(side: WidgetSide | null, lang: Lang) {
  const w = widgetCopy(lang);
  return side === "business"
    ? { label: w.logSale, link: LINKS.logSale, speakLink: LINKS.speakSale, speakLabel: w.speakSale }
    : { label: w.logSpend, link: LINKS.logSpend, speakLink: LINKS.speak, speakLabel: w.speakSpend };
}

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
  | { state: "stale"; side: WidgetSide; updated: string }
  | { state: "figure"; side: "personal"; amount: string | null; line: string | null; setLimit: boolean; updated: string; hidden: boolean }
  | { state: "figure"; side: "business"; amount: string | null; line: string | null; setLimit: false; updated: string; hidden: boolean };

export function safeView({ snapshot, hide, lang, now }: WidgetInput): SafeView {
  if (!snapshot) return { state: "open" };
  const updated = widgetCopy(lang).updated(clockTime(snapshot.updatedAt));
  if (!sameDay(snapshot.updatedAt, now)) return { state: "stale", side: sideOf(snapshot) ?? "personal", updated };
  return snapshot.v === 2 ? businessView(snapshot, hide, lang, updated) : figureView(snapshot, hide, lang, updated);
}

/** Business Home's own words and money format: "₦93,347.50" (kobo shown when there is some), a loss is "Under by ₦…". */
function businessView(s: BusinessSnapshot, hide: boolean, lang: Lang, updated: string): SafeView {
  if (hide) return { state: "figure", side: "business", amount: null, line: null, setLimit: false, updated, hidden: true };
  const profit = s.profitMonthKobo < 0 ? businessNativeCopy(lang).underBy(formatNaira(-s.profitMonthKobo)) : formatNaira(s.profitMonthKobo);
  return { state: "figure", side: "business", amount: formatNaira(s.soldTodayKobo), line: `${businessScreenCopy(lang).heroThisMonth}: ${profit}`, setLimit: false, updated, hidden: false };
}

function figureView(s: PersonalSnapshot, hide: boolean, lang: Lang, updated: string): SafeView {
  const copy = homeCopy(lang);
  const setLimit = s.basis !== "budget";
  if (hide) return { state: "figure", side: "personal", amount: null, line: null, setLimit, updated, hidden: true };
  // Whole naira, rounded DOWN, exactly as Home and Budgets show the daily figure: never kobo, never a little more than there is.
  const amount = s.leftTodayKobo !== null ? formatNaira(wholeNaira(s.leftTodayKobo)) : null;
  const line = s.remainingKobo !== null && !setLimit ? copy.leftFor(formatNaira(s.remainingKobo), s.period, s.daysLeft) : null;
  return { state: "figure", side: "personal", amount, line, setLimit, updated, hidden: false };
}

function Buttons({ lang, scheme, side }: { lang: Lang; scheme: WidgetScheme; side: WidgetSide }) {
  const a = actionsFor(side, lang);
  return (
    <FlexWidget style={{ flexDirection: "row", width: "match_parent", flexGap: 8 }}>
      <FlexWidget
        {...openUri(a.link)}
        accessibilityLabel={a.label}
        style={{ flex: 1, height: WIDGET_SIZES.touch, borderRadius: WIDGET_RADII["pp-md"], backgroundColor: wc("brand", scheme), flexDirection: "row", alignItems: "center", justifyContent: "center", flexGap: 8 }}
      >
        <SvgWidget svg={plusSvg("on-brand", scheme)} style={{ width: 22, height: 22 }} />
        <Words scheme={scheme} text={a.label} variant="label-lg" colour="on-brand" />
      </FlexWidget>
      <FlexWidget
        {...openUri(a.speakLink)}
        accessibilityLabel={a.speakLabel}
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

/** The 4×2: safe to spend today, or (business side) sold today. */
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
          <Words scheme={scheme} text={(view.side === "business" ? w.soldToday : copy.safeOverline).toUpperCase()} variant="overline" colour="on-hero" />
          <Words scheme={scheme} text={view.updated} variant="label-sm" colour="outline-strong" />
        </FlexWidget>
        {view.state === "stale" ? (
          <Words scheme={scheme} text={view.side === "business" ? w.staleBusinessBody : w.staleBody} variant="body-sm" colour="brand-on-dark" maxLines={2} />
        ) : (
          <FlexWidget style={{ flexDirection: "column", width: "match_parent" }}>
            {view.hidden ? <Words scheme={scheme} text={w.amountHidden} variant="title-md" colour="on-hero" /> : view.amount ? <Words scheme={scheme} text={view.amount} variant="amount-hero" colour="on-hero" /> : null}
            {view.line ? <Words scheme={scheme} text={view.line} variant="body-sm" colour="brand-on-dark" /> : null}
            {view.setLimit ? <Words scheme={scheme} text={copy.setLimit} variant="label-lg" colour="brand-on-dark" {...openUri(LINKS.setLimit)} /> : null}
          </FlexWidget>
        )}
      </FlexWidget>
      <Buttons lang={input.lang} scheme={scheme} side={view.side} />
    </FlexWidget>
  );
}

/** The 2×1: "Log a spend", or "Log a sale" when the kept snapshot is the Business Home's. */
export function LogSpendWidget({ lang, side = null, scheme = "light" }: Pick<WidgetInput, "lang"> & { side?: WidgetSide | null; scheme?: WidgetScheme }) {
  const a = actionsFor(side, lang);
  return (
    <FlexWidget
      {...openUri(a.link)}
      accessibilityLabel={a.label}
      style={{ width: "match_parent", height: "match_parent", backgroundColor: wc("hero", scheme), borderRadius: WIDGET_RADII["pp-xl"], paddingHorizontal: 14, flexDirection: "row", alignItems: "center", flexGap: 10, ...outline(scheme) }}
    >
      <FlexWidget style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: wc("brand", scheme), alignItems: "center", justifyContent: "center" }}>
        <SvgWidget svg={plusSvg("on-brand", scheme)} style={{ width: 22, height: 22 }} />
      </FlexWidget>
      <Words scheme={scheme} text={a.label} variant="label-lg" colour="on-hero" maxLines={2} />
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
  return name === SAFE_TO_SPEND_WIDGET ? <SafeToSpendWidget {...input} scheme={scheme} /> : <LogSpendWidget lang={input.lang} side={sideOf(input.snapshot)} scheme={scheme} />;
}
