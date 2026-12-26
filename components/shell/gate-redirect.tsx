import { router } from "expo-router";
import { useEffect } from "react";

/**
 * Sends "/" where the gate says. Unlike `<Redirect>` (which only acts when the screen gains focus), it acts whenever
 * the target changes, and it waits one tick: when the gate changes, the root stack swaps its allowed routes in its own
 * effect, which runs AFTER this screen's. Going at once could ask for a route that is not allowed yet.
 */
export function GateRedirect({ href }: { href: string }) {
  useEffect(() => {
    const timer = setTimeout(() => router.replace(href as never), 0);
    return () => clearTimeout(timer);
  }, [href]);
  return null;
}
