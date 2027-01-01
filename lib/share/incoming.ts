import { clearSharedPayloads, getSharedPayloads } from "expo-sharing";

import type { Gate } from "@/lib/auth/gate";
import type { ShareCopy } from "@/lib/messages-native/share-copy";
import { phoneKv, type PhoneKv } from "@/lib/widget/kv";

/**
 * What opened the app from outside (M8): text shared into PennyPlan from another app (Android's share sheet, text
 * only), and the home-screen widget's taps (`pennyplan://add`, `pennyplan://add?tab=speak`,
 * `pennyplan://budgets?budget=new`, and the business side's `pennyplan://add?side=business&kind=sale[&speak=1]`).
 * See lib/share/CLAUDE.md.
 *
 * `app/+native-intent.tsx` calls `redirectSystemPath` for every link that opens the app. A share or a widget tap is
 * noted here and sent to the hub route `/incoming` (always reachable), which waits for the gate: in the app, it opens
 * quick add (Paste alert with the words in) or the tapped screen; signed out or in setup, it goes where the gate says
 * and the shared words wait on this phone until Home shows (`takeKeptShare`). Every other link passes through untouched.
 *
 * Privacy: the shared words stay on this phone (memory, and the phone's key-value store so a sign-in that restarts the
 * app doesn't lose them), are never logged or sent anywhere by this module, and are removed as soon as quick add opens
 * with them or after a day.
 */

/** The web's paste box takes 500 characters (the API's limit for one message); quick add caps at the same. */
export const MAX_SHARE_CHARS = 500;
/** Shared words wait this long for the person to sign in or finish setup, then are dropped. */
export const KEEP_MS = 24 * 60 * 60 * 1000;
export const INCOMING_ROUTE = "/incoming";
export const SHARE_KEY = "pp.share.kept";

export interface SharePayloadLike {
  value?: string;
  mimeType?: string;
  shareType?: string;
}

/** Where a hub step goes: a path, or a path with its query (Expo Router's object form). */
export type HubHref = "/" | "/business" | { pathname: "/add" | "/budgets" | "/business/add"; params?: Record<string, string> };

export interface IncomingDeps {
  kv: PhoneKv;
  now: () => number;
  getSharedPayloads: () => SharePayloadLike[];
  clearSharedPayloads: () => void;
}

const REAL: IncomingDeps = { kv: phoneKv, now: () => Date.now(), getSharedPayloads, clearSharedPayloads };

// Noted by redirectSystemPath, taken by the hub. A widget tap lives in memory only (it just opens a screen).
let waitingOpen: HubHref | null = null;
let emptyShare = false;
let keptInMemory: { text: string; at: number } | null = null;

/** The first shared text (plain words or a link), trimmed and capped; null when nothing usable was shared (a picture, a file, blank). */
export function textFromPayloads(payloads: readonly SharePayloadLike[] | null | undefined): string | null {
  for (const p of payloads ?? []) {
    const type = p.shareType ?? "text";
    const mime = p.mimeType ?? "text/plain";
    if ((type !== "text" && type !== "url") || !mime.startsWith("text/")) continue;
    const text = (p.value ?? "").trim().slice(0, MAX_SHARE_CHARS).trim();
    if (text) return text;
  }
  return null;
}

/** A widget link (`pennyplan://add…`, `pennyplan://budgets?budget=new`) as the screen it opens; null for any other link. */
export function widgetTarget(url: URL): HubHref | null {
  if (url.hostname === "add" && url.searchParams.get("side") === "business") {
    const kind = url.searchParams.get("kind")?.toLowerCase();
    const params: Record<string, string> = { kind: kind && ["sale", "cost", "capital_in", "owner_draw"].includes(kind) ? kind : "sale" };
    if (url.searchParams.get("speak") === "1") params.speak = "1";
    return { pathname: "/business/add", params };
  }
  if (url.hostname === "add") {
    const tab = url.searchParams.get("tab");
    return tab && ["type", "speak", "receipt", "paste"].includes(tab) ? { pathname: "/add", params: { tab } } : { pathname: "/add" };
  }
  if (url.hostname === "budgets") return url.searchParams.get("budget") === "new" ? { pathname: "/budgets", params: { budget: "new" } } : { pathname: "/budgets" };
  return null;
}

function keep(text: string, deps: IncomingDeps) {
  keptInMemory = { text, at: deps.now() };
  deps.kv.set(SHARE_KEY, JSON.stringify(keptInMemory));
}

function readKept(deps: IncomingDeps): string | null {
  let kept = keptInMemory;
  if (!kept) {
    try {
      const raw = deps.kv.get(SHARE_KEY);
      const parsed = raw ? (JSON.parse(raw) as { text?: unknown; at?: unknown }) : null;
      kept = parsed && typeof parsed.text === "string" && typeof parsed.at === "number" ? { text: parsed.text, at: parsed.at } : null;
    } catch {
      kept = null;
    }
  }
  if (!kept) return null;
  if (deps.now() - kept.at > KEEP_MS || !kept.text.trim()) {
    forgetKept(deps);
    return null;
  }
  return kept.text.slice(0, MAX_SHARE_CHARS);
}

function forgetKept(deps: IncomingDeps) {
  keptInMemory = null;
  deps.kv.remove(SHARE_KEY);
}

/** The shared words waiting for the app, removed as they are handed over (so quick add never reopens with them). */
export function takeKeptShare(deps: IncomingDeps = REAL): string | null {
  const text = readKept(deps);
  if (text !== null) forgetKept(deps);
  return text;
}

/**
 * Expo Router's `redirectSystemPath` (app/+native-intent.tsx): a share or a widget tap goes to the hub; anything else
 * (the email sign-in link, other app links) is returned untouched. Never throws.
 */
export function redirectSystemPath({ path }: { path: string; initial?: boolean }, deps: IncomingDeps = REAL): string {
  try {
    if (typeof path !== "string") return path;
    let url: URL;
    try {
      url = new URL(path);
    } catch {
      return path; // a plain in-app path
    }
    if (url.protocol !== "pennyplan:") return path;
    if (url.hostname === "expo-sharing") {
      let payloads: SharePayloadLike[] = [];
      try {
        payloads = deps.getSharedPayloads() ?? [];
      } catch {
        payloads = [];
      }
      // Cleared at once: the words are ours now, and the share never opens quick add a second time.
      try {
        deps.clearSharedPayloads();
      } catch {
        // nothing to clear
      }
      const text = textFromPayloads(payloads);
      if (text) {
        keep(text, deps);
        emptyShare = false;
      } else emptyShare = true;
      return INCOMING_ROUTE;
    }
    const target = widgetTarget(url);
    if (target) {
      waitingOpen = target;
      return INCOMING_ROUTE;
    }
    return path;
  } catch {
    return path;
  }
}

export type HubStep = { kind: "wait" } | { kind: "go"; href: HubHref; say?: keyof ShareCopy };

/**
 * The hub's one decision, once the gate is known. In the app: shared words open quick add on Paste alert (they win over
 * a widget tap); a widget tap opens its screen; else Home. Anywhere else (signed out, session ended, setup, another
 * person's phone, update required): "/" (the gate's home), the widget tap dropped and the shared words kept for later.
 */
export function hubStep(gate: Gate, deps: IncomingDeps = REAL): HubStep {
  if (gate === "loading") return { kind: "wait" };
  const empty = emptyShare;
  emptyShare = false;
  const open = waitingOpen;
  waitingOpen = null;
  if (gate === "app") {
    const text = takeKeptShare(deps);
    if (text) return { kind: "go", href: { pathname: "/add", params: { tab: "paste", text } } };
    if (open) return { kind: "go", href: open };
    return { kind: "go", href: "/", ...(empty ? { say: "nothingToKeep" as const } : {}) };
  }
  const kept = readKept(deps) !== null;
  return { kind: "go", href: "/", ...(kept ? { say: "kept" as const } : empty ? { say: "nothingToKeep" as const } : {}) };
}

/** What the app knows about the person's sides (components/business `useAppSide`): the layout, and the business's state. */
export interface SideFacts {
  side: "personal" | "both" | "business-only" | "waiting";
  business: "loading" | "off" | "paused" | "on";
}

/**
 * A widget tap's screen, for the side this person has: nobody lands on a side they don't have.
 *  - The personal quick add (`/add`) for a business-only person (an old personal widget, or Android's cached one) opens
 *    the business Add sheet on Sale instead (Speak → listening); with the business turned off, the business screens.
 *  - The business Add sheet for someone with no business on (personal only, or turned off) opens the personal quick add.
 *  - "wait" while the answer isn't known yet (the business's state is still coming).
 * Anything else goes as it is (the personal tabs send a business-only person to the business screens themselves).
 */
export function hrefForSide(href: HubHref, facts: SideFacts): HubHref | "wait" {
  if (typeof href === "string") return href;
  if (href.pathname === "/add") {
    if (facts.side === "waiting") return "wait";
    if (facts.side !== "business-only") return href;
    if (facts.business !== "on") return "/business";
    return { pathname: "/business/add", params: { kind: "sale", ...(href.params?.tab === "speak" ? { speak: "1" } : {}) } };
  }
  if (href.pathname === "/business/add") {
    if (facts.side === "waiting" || facts.business === "loading") return "wait";
    if (facts.business === "on") return href;
    if (facts.side === "business-only") return "/business";
    return href.params?.speak === "1" ? { pathname: "/add", params: { tab: "speak" } } : { pathname: "/add" };
  }
  return href;
}

export function resetIncomingForTests(): void {
  waitingOpen = null;
  emptyShare = false;
  keptInMemory = null;
}
