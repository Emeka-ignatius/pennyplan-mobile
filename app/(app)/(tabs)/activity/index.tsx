import { PlaceholderScreen } from "@/components/shell/placeholder-screen";
import { homeCopyEnglish } from "@/lib/messages/copy";

/** Placeholder until the Activity agent builds it from its artboard. */
export default function Activity() {
  return <PlaceholderScreen area={homeCopyEnglish.navActivity} owner="Activity agent" />;
}
