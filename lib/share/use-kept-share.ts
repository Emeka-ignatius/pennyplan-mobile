import { router } from "expo-router";
import { useEffect } from "react";

import { takeKeptShare } from "./incoming";

/**
 * Home's one line for the share target: words shared while the person was signed out or in setup open quick add on
 * Paste alert the first time Home shows after that. Taken (and removed from the phone) as they are handed over.
 */
export function useKeptShare(take: () => string | null = takeKeptShare): void {
  useEffect(() => {
    const text = take();
    if (text) router.push({ pathname: "/add", params: { tab: "paste", text } } as never);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once, when Home first shows
  }, []);
}
