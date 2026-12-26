import { PlaceholderScreen } from "@/components/shell/placeholder-screen";
import { homeCopyEnglish } from "@/lib/messages/copy";

/** Placeholder until the quick-add agent builds it (P2-AddType and friends). */
export default function Add() {
  return <PlaceholderScreen area={homeCopyEnglish.navAdd} owner="Quick add agent" />;
}
