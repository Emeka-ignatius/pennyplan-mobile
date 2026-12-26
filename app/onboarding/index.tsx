import { PlaceholderScreen } from "@/components/shell/placeholder-screen";
import { firstRunCopy } from "@/lib/messages/first-run-copy";

/** Placeholder until the onboarding agent builds P1-Onboard1 to 4. */
export default function Onboarding() {
  return <PlaceholderScreen area={firstRunCopy.steps[0].title} owner="Onboarding agent" />;
}
