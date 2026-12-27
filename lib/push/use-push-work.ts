import { router } from "expo-router";
import { useEffect, useRef, useState } from "react";

import type { Gate } from "@/lib/auth/gate";
import type { Lang } from "@/lib/messages/messages";

import { syncPush } from "./push";
import type { PushHref } from "./routing";
import { startPush } from "./start";

/** Gates that may still become "app" (a tap waits through them); any other gate drops the tap. */
const WAITING: readonly Gate[] = ["loading", "finishing"];

/**
 * Push in the root layout (one call, before any early return):
 * - starts push once (`startPush`), and stops it when the layout goes
 * - registers this phone once the session's diary is claimed (setup or the app), again when the language changes
 *   (the channel's name follows it); `syncPush` itself sends only what changed
 * - opens the screen a tapped notice names, but only once the gate shows the app and "/" has moved on (so it is never
 *   undone by the start redirect). Signed out, or any screen but the app: the tap just opened the app.
 */
export function usePushWork({ gate, userId, lang, pathname }: { gate: Gate; userId: string | null; lang: Lang; pathname: string }): void {
  // The tap waiting to open (a ref: it is read and cleared in one step), and a tick that wakes the effect below.
  const pending = useRef<PushHref | null>(null);
  const [tick, setTick] = useState(0);
  const langRef = useRef(lang);
  useEffect(() => {
    langRef.current = lang;
  }, [lang]);

  useEffect(
    () =>
      startPush(
        (href) => {
          pending.current = href;
          setTick((n) => n + 1);
        },
        () => langRef.current,
      ),
    [],
  );

  const claimed = gate === "app" || gate === "onboarding";
  useEffect(() => {
    if (claimed && userId) void syncPush(userId, { lang });
  }, [claimed, userId, lang]);

  useEffect(() => {
    const href = pending.current;
    if (!href || WAITING.includes(gate)) return;
    if (gate !== "app") {
      pending.current = null; // signed out, setup, another person's phone: the tap just opened the app
      return;
    }
    if (pathname === "/") return; // the start redirect has not run yet
    pending.current = null;
    if (pathname !== href) router.push(href);
  }, [tick, gate, pathname]);
}
