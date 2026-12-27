import type { WidgetTaskHandlerProps } from "react-native-android-widget";

import { phoneKv, type PhoneKv } from "./kv";
import { readWidgetInput } from "./snapshot";
import { widgetFor } from "./views";

/**
 * Android asks for a widget's picture when it is added, resized, or its timer comes round (app.json
 * `updatePeriodMillis`). Drawn from the snapshot alone: no network, no diary, no sign-in token. Taps never come here:
 * they are links Android opens itself. Registered in the entry file (index.js) so it runs with the app closed.
 */
export function makeWidgetTaskHandler(kv: PhoneKv = phoneKv, now: () => number = Date.now) {
  return async function widgetTaskHandler({ widgetInfo, widgetAction, renderWidget }: WidgetTaskHandlerProps): Promise<void> {
    if (widgetAction === "WIDGET_DELETED" || widgetAction === "WIDGET_CLICK") return;
    renderWidget(widgetFor(widgetInfo.widgetName, readWidgetInput(kv, now())));
  };
}

export const widgetTaskHandler = makeWidgetTaskHandler();
