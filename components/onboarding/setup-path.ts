/**
 * The setup paths, with nothing on screen in them: a mirror of the web's `app/app/_lib/onboarding-path.ts`
 * (SPEC_BUSINESS_ONBOARDING.md sections 3 and 4). Which screens each answer to "What will you use PennyPlan for?" leads
 * to, where someone who left comes back, and the route of each screen in `app/onboarding/`.
 */
export type UseFor = "PERSONAL" | "BUSINESS" | "BOTH";

/**
 * name: name, language, the question (B3-Start) · business: your business and what it sells (B2-SetupBusiness) · places: where
 * sales and costs go (B3-Channels, My business) · money: how money comes in and where it lives (B3-BothStep3, Both) · first /
 * sale: log the first one (B2-FirstSale for the business paths)
 */
export type SetupScreen = "name" | "income" | "channels" | "first" | "business" | "places" | "money" | "sale";

/** Every path is four screens, as the designer drew them ("1 of 4" on B3-Start for all three answers). */
const SCREENS: Record<UseFor, SetupScreen[]> = {
  PERSONAL: ["name", "income", "channels", "first"],
  BUSINESS: ["name", "business", "places", "sale"],
  BOTH: ["name", "business", "money", "sale"],
};

/** Never more than four screens (DESIGN.md). Not asked yet: the personal ones. */
export const setupScreens = (useFor: UseFor | null | undefined): SetupScreen[] => SCREENS[useFor ?? "PERSONAL"];

/**
 * Where each setup screen lives. Every one is inside `app/onboarding/`, because while setup is unfinished the gate
 * (lib/auth/gate.ts) offers no other routes.
 *
 */
export const ONBOARDING_ROUTES = {
  name: "/onboarding",
  income: "/onboarding/income",
  channels: "/onboarding/channels",
  first: "/onboarding/first",
  business: "/onboarding/business",
  places: "/onboarding/places",
  money: "/onboarding/money",
  sale: "/onboarding/sale",
} as const satisfies Record<SetupScreen, string>;

/**
 * P1-SettingUp / B3-SettingUp: not a step of its own (it asks nothing, so the counter still reads "of 4"), but the screen shown
 * while step 3 is saved, between step 3 and the last screen: `channels` → first spend (My spending), `places` → first sale (My
 * business), `money` → first sale (Both). It does the saving itself (components/onboarding/setting-up.ts).
 */
export const SETTING_UP_ROUTE = "/onboarding/setting-up";

/** The route of business setup (B2-SetupBusiness). */
export const BUSINESS_SETUP_ROUTE = ONBOARDING_ROUTES.business;

/**
 * SPEC 13.1 item 2 (NOT confirmed by the owner yet): the step counter counts every screen the person will see on their
 * path, so the personal path reads "1 of 4" as on the artboards (the web reads "1 of 3", leaving the last screen out).
 * The recommended answer, kept here as one switch; it belongs in components/ui/pending-decisions.ts (lead to move it).
 */
export const COUNT_LAST_SCREEN = true;

/** "2 of 4": the step (counted from 1) and the total for this path. */
export function stepOf(screen: SetupScreen, useFor: UseFor | null | undefined): { step: number; total: number } {
  const screens = setupScreens(useFor);
  return { step: screens.indexOf(screen) + 1, total: COUNT_LAST_SCREEN ? screens.length : screens.length - 1 };
}

/** The screen after this one on the path, or null on the last. */
export function nextScreen(screen: SetupScreen, useFor: UseFor | null | undefined): SetupScreen | null {
  const screens = setupScreens(useFor);
  const at = screens.indexOf(screen);
  return at >= 0 && at < screens.length - 1 ? screens[at + 1] : null;
}

/**
 * The screen (counted from 1) to open for someone who has not finished. `stamp` means their setup is in fact complete (a
 * business-only person whose business was made) and only the "finished" mark still has to be saved.
 */
export function resumeAt({ useFor, hasBusiness }: { useFor: UseFor | null | undefined; hasBusiness: boolean }): { step: number; stamp: boolean } {
  if (!useFor || useFor === "PERSONAL") return { step: 1, stamp: false };
  if (!hasBusiness) return { step: 2, stamp: false };
  return { step: 3, stamp: useFor === "BUSINESS" }; // business only: where sales go (setup is already finished) · both: their own money
}
