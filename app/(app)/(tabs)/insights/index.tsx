import { PlaceholderScreen } from "@/components/shell/placeholder-screen";
import { homeCopyEnglish } from "@/lib/messages/copy";

/** Placeholder until the Insights agent builds it from its artboard. */
export default function Insights() {
  return <PlaceholderScreen area={homeCopyEnglish.navInsights} owner="Insights agent" />;
}
