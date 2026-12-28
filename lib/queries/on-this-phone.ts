import { useQuery } from "@tanstack/react-query";
import { useEffect } from "react";

import { usePhone } from "@/lib/auth/phone";
import type { LocalEntry, PennyPlanDb } from "@/lib/offline-sync/db";
import { getEntry, waitingItems, type WaitingItem } from "@/lib/offline-sync/read";
import { getDb } from "@/lib/offline-sync/runtime";
import { keys } from "@/lib/query/keys";

/**
 * What is on the phone and not yet on the server, read from the outbox (`waitingItems`), never from the API: the Home card for
 * entries the server could not take ("1 entry needs a look"), the refused mark on a row, and Settings › On this phone.
 * The refused reason stays as the server's code and details here; screens turn it into our own words (`components/phone`).
 */
export interface PhoneItem extends WaitingItem {
  /** the entry this change is about (entries only; null for a debt change, or an entry no longer on the phone) */
  entry: LocalEntry | null;
}

export interface OnThisPhone {
  items: PhoneItem[];
  /** entries with a refused change, for the rows' mark */
  refusedIds: ReadonlySet<string>;
}

/** One entry is listed once, even with more than one change queued: the newest status wins (a refused copy is replaced when edited). */
export async function readOnThisPhone(db: PennyPlanDb): Promise<OnThisPhone> {
  const all = await waitingItems(db);
  const seen = new Map<string, WaitingItem>();
  for (const item of all) {
    const key = `${item.queue}:${item.id}`;
    const before = seen.get(key);
    // a refused copy stays visible until the person changes the entry (which drops it); never hidden by a later pending one
    if (!before || item.status === "rejected") seen.set(key, item);
  }
  const items: PhoneItem[] = [];
  for (const item of seen.values()) items.push({ ...item, entry: item.queue === "entry" ? await getEntry(db, item.id) : null });
  const refusedIds = new Set(items.filter((i) => i.queue === "entry" && i.status === "rejected").map((i) => i.id));
  return { items, refusedIds };
}

const EMPTY: OnThisPhone = { items: [], refusedIds: new Set() };

/** Re-read whenever the sync reports (the pending count or state moved), so the Home card goes as soon as the server takes the fix. */
export function useOnThisPhone() {
  const phone = usePhone();
  const query = useQuery({
    queryKey: keys.onThisPhone,
    queryFn: async () => readOnThisPhone(await getDb()),
    networkMode: "always",
    staleTime: 0,
  });
  const { refetch } = query;
  useEffect(() => {
    void refetch();
  }, [phone.pending, phone.sync, refetch]);
  return { ...query, data: query.data ?? EMPTY };
}

/** Personal entries the server refused, for Home's card (business money never shows on the personal Home). */
export type RefusedEntry = PhoneItem & { entry: LocalEntry };
export const refusedPersonal = (data: OnThisPhone): RefusedEntry[] =>
  data.items.filter((i): i is PhoneItem & { entry: LocalEntry } => i.queue === "entry" && i.status === "rejected" && i.entry !== null && !i.entry.deleted && !i.entry.businessKind);
