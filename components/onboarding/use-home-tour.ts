import { useQueryClient } from "@tanstack/react-query";
import { Storage as KvStore } from "expo-sqlite/kv-store";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { useMe } from "@/lib/queries/me";
import { saveToursSeen } from "@/lib/queries/onboarding";
import { keys } from "@/lib/query/keys";
import { isTourSeen, needsSync, readDeviceSeen, rememberSeenOnDevice, unionSeen, type TourId } from "@/lib/tour/tour-logic";

import { useOnline } from "./parts";

/**
 * WHEN the Home tour shows: the web's tour rule (`penny-plan/app/app/_components/tour/tour-host.tsx`, with the shared
 * `lib/tour/tour-logic.ts`). Once per person: "seen" is remembered on the account (`toursSeen`, so a new phone does not
 * repeat it) and on this phone (so it is right with no signal). It starts after a short pause so Home can settle, and
 * never while `blocked` (a sheet or the entry detail is open). Finishing or skipping both count as seen.
 */
export const HOME_TOUR = "home";
/** B3-BusinessTour: the business Home's first-run card (the web's tour id for the business pages) */
export const BUSINESS_TOUR = "business";
/** the web waits 900 ms after the page opens */
export const TOUR_DELAY_MS = 900;

/** The phone's own copy of "tours seen", per person (two people can share a phone). Reads and writes never throw. */
export type TourStore = Pick<Storage, "getItem" | "setItem" | "removeItem">;

/** expo-sqlite's small key-value store (already in the app; no new dependency), in the shape tour-logic expects. */
export const deviceTourStore: TourStore = {
  getItem: (key) => KvStore.getItemSync(key),
  setItem: (key, value) => KvStore.setItemSync(key, value),
  removeItem: (key) => void KvStore.removeItemSync(key),
};

export interface HomeTourState {
  /** true when the tour should be on screen now */
  show: boolean;
  /** "Got it" or "Skip tour": remembered on this phone at once, and on the account when there is a signal */
  finish: () => void;
}

export function useHomeTour({ blocked = false, store = deviceTourStore, delayMs = TOUR_DELAY_MS, tour = HOME_TOUR }: { blocked?: boolean; store?: TourStore; delayMs?: number; tour?: Extract<TourId, "home" | "business"> } = {}): HomeTourState {
  const queryClient = useQueryClient();
  const me = useMe();
  const online = useOnline();
  const userId = me.data?.id ?? null;
  const account = me.data?.toursSeen;
  const [written, setWritten] = useState(0); // bumped after this phone's copy changes, so it is read again
  const [finishedFor, setFinishedFor] = useState<string | null>(null); // finished here, even if the phone could not remember it
  const [active, setActive] = useState(false);
  const sent = useRef("");

  // eslint-disable-next-line react-hooks/exhaustive-deps -- `written` re-reads the phone's copy after a write
  const device = useMemo(() => (userId ? readDeviceSeen(store, userId) : null), [userId, store, written]);

  const tell = useCallback(
    (next: string[]) => {
      sent.current = next.join(",");
      // A failed save is not retried in a loop: this phone still remembers, and the next visit tries again.
      saveToursSeen(next).then(
        (saved) => queryClient.setQueryData(keys.me, saved),
        () => undefined,
      );
    },
    [queryClient],
  );

  // This phone knows of tours the account does not (finished with no signal): tell the account once we can.
  useEffect(() => {
    if (!userId || !device || !online || !needsSync(account, device)) return;
    const next = unionSeen(account, device);
    if (sent.current === next.join(",")) return;
    tell(next);
  }, [userId, device, account, online, tell]);

  const eligible = !!userId && device !== null && finishedFor !== userId && !isTourSeen(tour, account, device) && !blocked;
  // Starts after a pause; anything that blocks it (a sheet opening) ends it quietly, not counted as seen.
  useEffect(() => {
    if (!eligible) return;
    const timer = setTimeout(() => setActive(true), delayMs);
    return () => {
      clearTimeout(timer);
      setActive(false);
    };
  }, [eligible, delayMs]);

  const finish = useCallback(() => {
    setActive(false);
    if (!userId) return;
    const next = unionSeen(account, device, [tour]);
    rememberSeenOnDevice(store, userId, next);
    setFinishedFor(userId);
    setWritten((n) => n + 1);
    if (online) tell(next);
  }, [userId, account, device, store, online, tell, tour]);

  return { show: active && eligible, finish };
}
