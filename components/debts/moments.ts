import { router } from "expo-router";

/**
 * The "cleared" moment opens once per debt (SPEC_DEBTS section 10, "Moments"). The debt remembers it was shown (`celebratedAt`,
 * synced, so no other phone shows it again); until that is saved, this set stops a second screen from opening it twice.
 */
const opened = new Set<string>();

export function openClearedMoment(debtId: string): void {
  if (opened.has(debtId)) return;
  opened.add(debtId);
  router.push({ pathname: "/debts/cleared", params: { id: debtId } });
}

/** For tests only. */
export const __resetMoments = () => opened.clear();
