import { friendlyError, type Lang } from "@/lib/messages/messages";
import type { WaitingItem } from "@/lib/offline-sync/read";

/**
 * Why the server could not take a change, in our own words, the same way the web's Home card does it (`friendlyError`): the
 * server's code and detail lines only pick which of our messages to show ("this is an income category…" → "Pick a category for
 * spending, or switch this entry to money received."). The server's own text, codes and details are never shown.
 */
export function refusedReason(item: Pick<WaitingItem, "errorCode" | "errorDetails">, lang: Lang): string {
  return friendlyError({ code: item.errorCode ?? "BAD_REQUEST", details: item.errorDetails }, lang).body;
}
