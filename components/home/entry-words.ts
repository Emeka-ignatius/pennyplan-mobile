import { categoryKeyFromId } from "@/components/pp/category-tile";

/**
 * How an entry is named in a list, as on the web's entry row: a specific category ("Food") leads, with the person's note
 * beneath; a plain "Other" says nothing, so then their own words lead and the category follows.
 */
export function entryTitle(
  entry: { type: "EXPENSE" | "INCOME"; categoryId: string | null; note: string | null; counterparty: string | null },
  categoryName: string | null,
  fallback: { spent: string; received: string },
): { title: string; detail: string | null } {
  const key = categoryKeyFromId(entry.categoryId);
  const generic = !categoryName || key === "other_expense" || key === "other_income";
  if (!generic) return { title: categoryName, detail: entry.note || entry.counterparty || null };
  const title = entry.note || entry.counterparty || categoryName || (entry.type === "INCOME" ? fallback.received : fallback.spent);
  return { title, detail: categoryName && title !== categoryName ? categoryName : null };
}

/** "9:40 am" (the web's format), or "Just now" for an entry made under a minute ago. */
export function entryTime(iso: string, justNow: string, now: Date = new Date()): string {
  const at = new Date(iso);
  const age = now.getTime() - at.getTime();
  if (age >= 0 && age < 60_000) return justNow;
  return at.toLocaleTimeString("en-NG", { hour: "numeric", minute: "2-digit" });
}

/** "Friday, 26 December" above the greeting (Main.dc.html). */
export const dateLine = (now: Date = new Date()) => now.toLocaleDateString("en-NG", { weekday: "long", day: "numeric", month: "long" });
