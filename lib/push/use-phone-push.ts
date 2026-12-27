import { useCallback, useEffect, useState } from "react";
import { AppState } from "react-native";

import type { Lang } from "@/lib/messages/messages";

import { readPhonePush, syncPush, turnOff, turnOn, type PhonePushState, type TurnOnOutcome } from "./push";

export type PhonePushRow = "loading" | "not-ready" | "on" | "off" | "blocked";

/** What the "Reminders on this phone" row shows. Pure, so every state is tested. */
export function phonePushRow(state: PhonePushState | null): PhonePushRow {
  if (!state) return "loading";
  if (!state.ready) return "not-ready";
  if (state.permission.status === "granted") return state.off ? "off" : "on";
  // Android will not ask again after a no (or the person turned it off in the phone's settings): only settings can help.
  if (state.permission.status === "denied" && !state.permission.canAskAgain) return "blocked";
  return "off";
}

/**
 * The phone's side of Settings › Reminders: is this phone showing reminders, and the two things a person can do. Read
 * again whenever the app comes back to the front (the person may have just allowed notifications in the phone's
 * settings). Turning on is the only place the app asks Android for permission, and only from a tap.
 */
export function usePhonePush(userId: string | null, lang: Lang) {
  const [state, setState] = useState<PhonePushState | null>(null);
  const [busy, setBusy] = useState(false);

  const look = useCallback(async () => {
    const next = await readPhonePush(userId);
    setState(next);
    return next;
  }, [userId]);

  useEffect(() => {
    let live = true;
    void readPhonePush(userId).then((next) => live && setState(next));
    const sub = AppState.addEventListener("change", (s) => {
      if (s !== "active") return;
      void readPhonePush(userId).then((next) => {
        if (!live) return;
        setState(next);
        // just allowed in the phone's settings: register now rather than at the next start
        if (userId && phonePushRow(next) === "on") void syncPush(userId, { lang });
      });
    });
    return () => {
      live = false;
      sub.remove();
    };
  }, [userId, lang]);

  const enable = useCallback(async (): Promise<TurnOnOutcome> => {
    if (!userId) return "problem";
    setBusy(true);
    try {
      return await turnOn(userId, lang);
    } finally {
      await look();
      setBusy(false);
    }
  }, [userId, lang, look]);

  const disable = useCallback(async (): Promise<"off" | "later"> => {
    if (!userId) return "off";
    setBusy(true);
    try {
      return await turnOff(userId);
    } finally {
      await look();
      setBusy(false);
    }
  }, [userId, look]);

  return { row: phonePushRow(state), busy, enable, disable };
}
