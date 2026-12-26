import { PlaceholderScreen } from "@/components/shell/placeholder-screen";
import { homeCopyEnglish } from "@/lib/messages/copy";

/** Placeholder until the M7 (Home screen agent) builds it from its artboard. */
export default function Home() {
  return <PlaceholderScreen area={homeCopyEnglish.navHome} owner="M7 (Home screen agent)" />;
}
