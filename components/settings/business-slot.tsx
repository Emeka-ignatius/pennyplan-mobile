import { router } from "expo-router";

import { Store } from "@/components/ui/icons";
import { ListRow } from "@/components/ui/list-row";
import type { Lang } from "@/lib/lang";
import { businessWords } from "@/lib/messages-native/business-copy";
import { useBusinessState } from "@/lib/queries/business";

/**
 * "I run a business" in Settings › Your money (B2-BusinessSettings), filled by the Business agent (M7b). As on the web: shown only
 * when GET /v1/business says Business mode is `available`; its line is the business name, "Turned off" while paused, or the
 * invitation while it was never turned on. Opens the business settings screen.
 */
export function BusinessSettingsRow({ lang }: { lang: Lang }) {
  const state = useBusinessState();
  if (!state.data?.available) return null;
  const b = businessWords(lang);
  const business = state.data.business;
  const subtitle = !business ? b.rowHintOff : business.paused ? b.rowHintPaused : business.name;
  return <ListRow divided icon={Store} title={b.rowTitle} subtitle={subtitle} onPress={() => router.push("/business/settings")} testID="settings-business" />;
}
