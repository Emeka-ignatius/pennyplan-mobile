import { useState } from "react";
import { Platform } from "react-native";

import type { Lang } from "@/lib/messages/messages";
import { widgetCopy } from "@/lib/messages-native/widget-copy";
import { phoneKv, type PhoneKv } from "@/lib/widget/kv";
import { readHideAmounts, writeHideAmounts } from "@/lib/widget/snapshot";
import { refreshWidgets } from "@/lib/widget/update";

import { SwitchRow } from "./parts";

/**
 * Settings › "Hide amounts on the widget" (spec 13.1 item 15). Kept on this phone only (the widget lives here), and the
 * widget is redrawn at once. Android only: there is no PennyPlan widget anywhere else.
 */
export function WidgetAmountsRow({ lang, divided, kv = phoneKv, refresh = () => refreshWidgets(kv) }: { lang: Lang; divided?: boolean; kv?: PhoneKv; refresh?: () => Promise<void> }) {
  const w = widgetCopy(lang);
  const [hide, setHide] = useState(() => readHideAmounts(kv));
  if (Platform.OS !== "android") return null;
  const change = (next: boolean) => {
    setHide(next);
    writeHideAmounts(next, kv);
    void refresh().catch(() => undefined);
  };
  return <SwitchRow title={w.hideRowTitle} hint={w.hideRowHint} value={hide} onValueChange={change} divided={divided} testID="settings-widget-amounts" />;
}
