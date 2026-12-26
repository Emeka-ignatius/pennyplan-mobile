import { PlaceholderScreen } from "@/components/shell/placeholder-screen";
import { onboardingCopy } from "@/lib/messages/onboarding-copy";

/**
 * TODO(Business agent): B2-FirstSale, the last screen of the My business and Both paths. Setup is already finished on
 * the server when it shows. When the sale is logged (through the outbox, as a business entry), or on "I'll do it later",
 * call `finishSetup(queryClient, useSetup().finished)` (components/onboarding/setup-actions.ts): GET /v1/me is read
 * again (and the saved answer used at once, so it works offline) and the gate moves to the tabs by itself. Never
 * navigate there by hand. The words are `useSetup().copy` (sale* lines).
 */
export default function FirstSale() {
  return <PlaceholderScreen area={onboardingCopy.saleTitleLead + onboardingCopy.saleTitleAccent} owner="Business agent (B2-FirstSale)" />;
}
