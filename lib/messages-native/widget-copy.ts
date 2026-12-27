import type { Lang } from "@/lib/messages/messages";

/**
 * Words for the home-screen widget (M8, P5-Widget) and its Settings switch that the web's copy doesn't have. The
 * overline, "Set a weekly limit" and the "₦… left for the week" line come from the web's `homeCopy` (lib/messages), so
 * the widget and Home always say the same thing.
 *
 * A widget can't change language while it sits on the home screen: it is drawn with the last language the app knew
 * (lib/widget/snapshot.ts). Nothing here may carry an amount or a name: the widget is on the home screen for anyone to
 * see (widget-copy.test.ts). Pidgin lines are a first pass and need a native speaker's review before launch.
 * Mobile-only for now: each line is to move to the web's copy later.
 */
export interface WidgetCopy {
  /** the main button on both widgets */
  logSpend: string;
  /** the mic button, read by a screen reader */
  speakSpend: string;
  /** "Updated 9:40 am": when the app last had the figure */
  updated: (time: string) => string;
  /** no figure kept (signed out, or the app hasn't shown Home yet) */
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
}

const EN: WidgetCopy = {
  logSpend: "Log a spend",
  speakSpend: "Speak your spend",
  updated: (time) => `Updated ${time}`,
  openTitle: "PennyPlan",
  openBody: "Open PennyPlan to see what is safe to spend today.",
  openAction: "Open PennyPlan",
  staleBody: "Open PennyPlan to see today's figure.",
  amountHidden: "Amount hidden",
  hideRowTitle: "Hide amounts on the widget",
  hideRowHint: "The home-screen widget shows \"Amount hidden\" instead of what is safe to spend.",
};

const PCM: WidgetCopy = {
  logSpend: "Write wetin you spend",
  speakSpend: "Talk wetin you spend",
  updated: (time) => `E update ${time}`,
  openTitle: "PennyPlan",
  openBody: "Open PennyPlan make you see wetin safe to spend today.",
  openAction: "Open PennyPlan",
  staleBody: "Open PennyPlan make you see today own.",
  amountHidden: "We hide the money",
  hideRowTitle: "Hide money for the widget",
  hideRowHint: "The widget for your home screen go show \"We hide the money\" instead of wetin safe to spend.",
};

export const widgetCopy = (lang: Lang): WidgetCopy => (lang === "PCM" ? PCM : EN);
export const widgetCopyEnglish = EN;
