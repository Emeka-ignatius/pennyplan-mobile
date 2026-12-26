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

/**
 * The running triggers. Calling it stops everything (sign-out, before `prepareSignOut`). `request()` asks for a sync after a change
 * was saved on the phone (see `startSyncTriggers`).
 */
export type SyncTriggers = (() => void) & { request: () => void };

type Why = "start" | "reconnect" | "foreground" | "retry" | "request";

/**
 * Starts watching. Returns the function that stops everything, with `request()` attached.
 *
 * One cycle at a time: anything asked for while a cycle runs becomes ONE follow-up cycle right after it (a change saved during a
 * cycle may have missed it). `request()` (a change was just saved on the phone) is the polite reason: it does nothing with no signal
 * (the reconnect sends it), while a pause after a failed try is running (the timer tries; no hammering), after the sign-in expired or
 * the diary turned out to be someone else's (signing in starts the sync again), or once stopped; and its follow-up is dropped when
 * the cycle it waited for could not get through. A reconnect or foreground asked for during a cycle always gets its follow-up.
 */
export function startSyncTriggers(deps: TriggerDeps): SyncTriggers {
  const setTimer = deps.setTimer ?? ((fn: () => void, ms: number) => setTimeout(fn, ms));
  const clearTimer = deps.clearTimer ?? ((h: unknown) => clearTimeout(h as ReturnType<typeof setTimeout>));
  let failures = 0;
  let timer: unknown = null;
  let stopped = false;
  let online = true;
  let running = false;
  /** a follow-up asked for while a cycle runs: "fresh" (reconnect, foreground, start) always runs; "request" only after a good cycle */
  let again: "fresh" | "request" | null = null;
  /** a pause after a failed try (or while the phone is being handed over) is running: requests wait for its timer */
  let backingOff = false;
  /** the last cycle said "needs-signin" or "not-owner": requests wait for the person */
  let waitingForPerson = false;

  const cancelTimer = () => {
    if (timer !== null) clearTimer(timer);
    timer = null;
  };

  const schedule = (ms: number) => {
    cancelTimer();
    if (!stopped) timer = setTimer(() => void run("retry"), ms);
  };

  async function run(why: Why): Promise<void> {
    if (stopped) return;
    if (running) {
      again = why === "request" || why === "retry" ? (again ?? "request") : "fresh";
      return;
    }
    running = true;
    backingOff = false;
    if (why !== "retry") failures = 0; // a fresh reason to try: start the pauses again from the shortest
    cancelTimer();
    let outcome: SyncOutcome | undefined;
    try {
      outcome = await deps.runCycle();
    } catch {
      outcome = { state: "offline", pending: -1 }; // a storage hiccup: try again later, nothing was lost
    } finally {
      running = false;
    }
    const next = again;
    again = null;
    if (stopped || !outcome) return;
    deps.onOutcome?.(outcome);
    waitingForPerson = outcome.state === "needs-signin" || outcome.state === "not-owner";
    switch (outcome.state) {
      case "offline":
      case "blocked":
        if (next === "fresh") return void run("reconnect");
        schedule(nextRetryDelay(failures++));
        backingOff = true;
        return;
      case "busy":
        schedule(RETRY_BASE_MS);
        backingOff = true;
        return;
      case "needs-signin":
      case "not-owner":
        return; // waiting for the person: signing in starts it again
      default:
        failures = 0;
        if (next === "fresh") return void run("foreground");
        if (next === "request" && online) return void run("request");
        // Debts that could not go held some repayments back, or something was added during the run: try again soon.
        if ((await deps.pendingCount().catch(() => 0)) > 0 && online && !running && !stopped) schedule(RETRY_BASE_MS);
    }
  }

  const request = () => {
    if (stopped || waitingForPerson || !online || backingOff) return;
    void run("request");
  };

  const stopNetwork = deps.subscribeNetwork((isOnline) => {
    const cameBack = isOnline && !online;
    online = isOnline;
    if (cameBack) void run("reconnect");
  });
  const stopForeground = deps.subscribeForeground(() => void run("foreground"));
  void run("start");

  const stop = () => {
    stopped = true;
    cancelTimer();
    stopNetwork();
    stopForeground();
  };
  return Object.assign(stop, { request });
}
