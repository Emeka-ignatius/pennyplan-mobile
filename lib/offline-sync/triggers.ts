import type { SyncOutcome } from "./sync";

/**
 * When to sync, kept apart from React Native so it can be tested with fakes: on start, when the connection comes back, when the app
 * comes back to the front, and, while something is still waiting, again after a growing pause (5 s, 10 s, 20 s … up to 5 minutes).
 * The network state is only a HINT: a "connected" phone may have no data, a "disconnected" one may have some. So a reconnect or a
 * foreground always tries, and an attempt that fails is simply "offline" and tried again later. Nothing here ever drops anything:
 * it only decides when to call the sync.
 */
export interface TriggerDeps {
  /** One full sync (`runSyncCycle`), or undefined when nobody is signed in. */
  runCycle: () => Promise<SyncOutcome | undefined>;
  /** How much is still waiting after a run (`outboxCounts(db).pending`). */
  pendingCount: () => Promise<number>;
  /** Calls back with true/false when the phone's network changes. Returns the function that stops listening. */
  subscribeNetwork: (onChange: (online: boolean) => void) => () => void;
  /** Calls back when the app comes back to the front. Returns the function that stops listening. */
  subscribeForeground: (onForeground: () => void) => () => void;
  onOutcome?: (outcome: SyncOutcome) => void;
  setTimer?: (fn: () => void, ms: number) => unknown;
  clearTimer?: (handle: unknown) => void;
}

export const RETRY_BASE_MS = 5_000;
export const RETRY_MAX_MS = 5 * 60_000;

/** The pause before the next automatic try, after `failures` tries in a row that could not get through. */
export const nextRetryDelay = (failures: number): number => Math.min(RETRY_MAX_MS, RETRY_BASE_MS * 2 ** Math.max(0, failures));

/** Starts watching. Returns the function that stops everything (call it on sign-out, before `prepareSignOut`). */
export function startSyncTriggers(deps: TriggerDeps): () => void {
  const setTimer = deps.setTimer ?? ((fn: () => void, ms: number) => setTimeout(fn, ms));
  const clearTimer = deps.clearTimer ?? ((h: unknown) => clearTimeout(h as ReturnType<typeof setTimeout>));
  let failures = 0;
  let timer: unknown = null;
  let stopped = false;
  let online = true;

  const cancelTimer = () => {
    if (timer !== null) clearTimer(timer);
    timer = null;
  };

  const schedule = (ms: number) => {
    cancelTimer();
    if (!stopped) timer = setTimer(() => void run("retry"), ms);
  };

  async function run(why: "start" | "reconnect" | "foreground" | "retry"): Promise<void> {
    if (stopped) return;
    if (why !== "retry") failures = 0; // a fresh reason to try: start the pauses again from the shortest
    cancelTimer();
    let outcome: SyncOutcome | undefined;
    try {
      outcome = await deps.runCycle();
    } catch {
      outcome = { state: "offline", pending: -1 }; // a storage hiccup: try again later, nothing was lost
    }
    if (stopped || !outcome) return;
    deps.onOutcome?.(outcome);
    switch (outcome.state) {
      case "offline":
      case "blocked":
        schedule(nextRetryDelay(failures++));
        return;
      case "busy":
        schedule(RETRY_BASE_MS);
        return;
      case "needs-signin":
      case "not-owner":
        return; // waiting for the person: signing in starts it again
      default:
        failures = 0;
        // Debts that could not go held some repayments back, or something was added during the run: try again soon.
        if ((await deps.pendingCount().catch(() => 0)) > 0 && online) schedule(RETRY_BASE_MS);
    }
  }

  const stopNetwork = deps.subscribeNetwork((isOnline) => {
    const cameBack = isOnline && !online;
    online = isOnline;
    if (cameBack) void run("reconnect");
  });
  const stopForeground = deps.subscribeForeground(() => void run("foreground"));
  void run("start");

  return () => {
    stopped = true;
    cancelTimer();
    stopNetwork();
    stopForeground();
  };
}
