import { PlaceholderScreen } from "@/components/shell/placeholder-screen";
import { onboardingCopy } from "@/lib/messages/onboarding-copy";

/**
 * TODO(Business agent): B2-SetupBusiness, screen 2 of the My business and Both paths (BUSINESS_SETUP_ROUTE in
 * components/onboarding/setup-path.ts). It lives here, inside app/onboarding, because the gate offers no other routes
 * until setup is finished. What it must do, as the web's `business-setup.tsx` does:
 *  - POST /v1/business (needs a connection; offline keeps every box and says `bizNeedsConnection`).
 *  - My business: then `const finished = await markOnboarded()` (components/onboarding/setup-actions.ts),
 *    `useSetup().set({ finished })`, then `router.push(ONBOARDING_ROUTES.sale)`. Do NOT put that answer into keys.me
 *    yourself, or the gate leaves setup before the first sale.
 *  - Both: then `router.push(ONBOARDING_ROUTES.money)` (built: "your own money", which goes on to the sale).
 * The words are `useSetup().copy` (biz* lines, English and Pidgin).
 */
export default function BusinessSetup() {
  return <PlaceholderScreen area={onboardingCopy.bizTitle} owner="Business agent (B2-SetupBusiness)" />;
}
