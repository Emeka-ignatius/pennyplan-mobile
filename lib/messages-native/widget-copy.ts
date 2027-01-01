import type { Lang } from "@/lib/lang/messages";

/**
 * Words for the home-screen widget (M8, P5-Widget) and its Settings switch that the web's copy doesn't have. The
 * overline, "Set a weekly limit" and the "₦… left for the week" line come from the web's `homeCopy` (lib/messages), so
 * the widget and Home always say the same thing.
 *
 * A widget can't change language while it sits on the home screen: it is drawn with the last language the app knew
 * (lib/widget/snapshot.ts). Nothing here may carry an amount or a name: the widget is on the home screen for anyone to
 * see (widget-copy.test.ts). Pidgin lines are a first pass and need a native speaker's review before launch.
 * Mobile-only for now: each line is to move to the web's copy later.
 *
 * Business side (the widget shows the side whose Home was opened last): "Log a sale", "Sold today", and the stale line.
 * "Profit this month" and "Under by ₦…" come from the business copy (businessScreenCopy, businessNativeCopy), as on
 * Business Home. PCM business lines: DRAFT, first pass, added 31 Dec 2026; not reviewed by a native speaker.
 */
export interface WidgetCopy {
  /** the main button on both widgets */
  logSpend: string;
  /** the mic button, read by a screen reader */
  speakSpend: string;
  /** "Updated 9:40 am": when the app last had the figure */
  updated: (time: string) => string;
  /** no figure kept (signed out, or the app hasn't shown a Home yet): said for both sides, as the side isn't known */
  openTitle: string;
  openBody: string;
  openAction: string;
  /** the figure is from an earlier day */
  staleBody: string;
  /** amounts hidden (the Settings switch) */
  amountHidden: string;
  /** Settings › the switch */
  hideRowTitle: string;
  hideRowHint: string;
  /** business side: the main button on both widgets */
  logSale: string;
  /** business side: the mic button, read by a screen reader */
  speakSale: string;
  /** business side: the 4×2's overline */
  soldToday: string;
  /** business side: the figures are from an earlier day */
  staleBusinessBody: string;
}

const EN: WidgetCopy = {
  logSpend: "Log a spend",
  speakSpend: "Speak your spend",
  updated: (time) => `Updated ${time}`,
  openTitle: "PennyPlan",
  openBody: "Open PennyPlan to see your figures for today.",
  openAction: "Open PennyPlan",
  staleBody: "Open PennyPlan to see today's figure.",
  amountHidden: "Amount hidden",
  hideRowTitle: "Hide amounts on the widget",
  hideRowHint: "The home-screen widget shows \"Amount hidden\" instead of any amount.",
  logSale: "Log a sale",
  speakSale: "Speak your sale",
  soldToday: "Sold today",
  staleBusinessBody: "Open PennyPlan to see today's sales.",
};

const PCM: WidgetCopy = {
  logSpend: "Write wetin you spend",
  speakSpend: "Talk wetin you spend",
  updated: (time) => `E update ${time}`,
  openTitle: "PennyPlan",
  openBody: "Open PennyPlan make you see your figures for today.",
  openAction: "Open PennyPlan",
  staleBody: "Open PennyPlan make you see today own.",
  amountHidden: "We hide the money",
  hideRowTitle: "Hide money for the widget",
  hideRowHint: "The widget for your home screen go show \"We hide the money\" instead of the money.",
  // DRAFT (business side, first pass, not reviewed)
  logSale: "Write wetin you sell",
  speakSale: "Talk wetin you sell",
  soldToday: "Wetin you sell today",
  staleBusinessBody: "Open PennyPlan make you see today sales.",
};

export const widgetCopy = (lang: Lang): WidgetCopy => (lang === "PCM" ? PCM : EN);
export const widgetCopyEnglish = EN;
