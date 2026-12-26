import { PlaceholderScreen } from "@/components/shell/placeholder-screen";
import { homeCopyEnglish } from "@/lib/messages/copy";

/** Placeholder until the Budgets agent builds it from its artboard. */
export default function Budgets() {
  return <PlaceholderScreen area={homeCopyEnglish.navBudgets} owner="Budgets agent" />;
}
