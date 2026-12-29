import { useQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";

import { langOf, type Lang } from "@/lib/lang";
import { outboxCounts, recentEntries } from "@/lib/offline-sync/outbox";
import { entriesOnDay } from "@/lib/offline-sync/read";
import { getDb, subscribeNetwork } from "@/lib/offline-sync/runtime";
import { keys } from "@/lib/query/keys";
import { useMe } from "@/lib/queries/me";

/** The person's language for the words on screen (every language the web offers; lib/lang). English until GET /v1/me answers. */
export function useLang(): Lang {
  const me = useMe();
  return langOf(me.data?.language);
}

/**
 * Today's entries as the diary on the phone has them (newest first, personal only), with how many changes wait to be
 * sent. Read from SQLite, so it works with no signal (`networkMode: "always"`: TanStack would otherwise pause it).
 */
export function useTodayOnPhone(day: string) {
  return useQuery({
    queryKey: keys.diaryDay(day),
    queryFn: async () => {
      const db = await getDb();
      const [entries, counts] = await Promise.all([entriesOnDay(db, day), outboxCounts(db)]);
      return { entries, pending: counts.pending };
    },
    networkMode: "always",
    staleTime: 0,
  });
}

/** The person's recent entries (for the "most used" category chips), read on the phone. */
export function useRecentOnPhone() {
  return useQuery({
    queryKey: [...keys.diary, "recent"],
    queryFn: async () => recentEntries(await getDb(), 100),
    networkMode: "always",
    staleTime: 0,
  });
}

/** The phone's network, as a hint only (null until the first answer). Logging never waits for it. */
export function useOnline(): boolean | null {
  const [online, setOnline] = useState<boolean | null>(null);
  useEffect(() => subscribeNetwork(setOnline), []);
  return online;
}
