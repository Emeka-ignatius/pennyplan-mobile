import { Platform } from "react-native";
import { requestWidgetUpdate } from "react-native-android-widget";

import { phoneKv, type PhoneKv } from "./kv";
import { readWidgetInput } from "./snapshot";
import { WIDGET_NAMES, widgetFor } from "./views";

/**
 * Redraws every PennyPlan widget on the home screen from the snapshot (both sizes: the 2×1 follows the language too).
 * Android only; a phone with no widget added does nothing. Never throws: a widget must never break a screen.
 */
export async function refreshWidgets(kv: PhoneKv = phoneKv): Promise<void> {
  if (Platform.OS !== "android") return;
  await Promise.all(
    WIDGET_NAMES.map((widgetName) =>
      requestWidgetUpdate({ widgetName, renderWidget: () => widgetFor(widgetName, readWidgetInput(kv)) }).catch(() => undefined),
    ),
  ).catch(() => undefined);
}
