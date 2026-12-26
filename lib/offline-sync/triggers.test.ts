// Native only (the web's use-diary listens to window online/visibility and retries every 30 s): when the phone syncs.
import type { SyncOutcome } from "./sync";
import { nextRetryDelay, RETRY_BASE_MS, RETRY_MAX_MS, startSyncTriggers } from "./triggers";

function harness(outcomes: SyncOutcome[], pending = 0) {
  const calls: string[] = [];
  let network: (online: boolean) => void = () => undefined;
  let foreground: () => void = () => undefined;
  const timers: { fn: () => void; ms: number }[] = [];
  let unsubscribed = 0;
  const stop = startSyncTriggers({
    runCycle: async () => {
      calls.push("run");
      return outcomes.shift() ?? { state: "nothing" };
    },
    pendingCount: async () => pending,
    subscribeNetwork: (cb) => ((network = cb), () => void unsubscribed++),
    subscribeForeground: (cb) => ((foreground = cb), () => void unsubscribed++),
    setTimer: (fn, ms) => {
      const t = { fn, ms };
      timers.push(t);
      return t;
    },
    clearTimer: (h) => {
      const i = timers.indexOf(h as (typeof timers)[number]);
      if (i >= 0) timers.splice(i, 1);
    },
  });
  const settle = () => new Promise((r) => setTimeout(r, 0));
  return { calls, timers, stop, settle, network: (o: boolean) => network(o), foreground: () => foreground(), unsubscribed: () => unsubscribed };
}

describe("when the phone syncs", () => {
  it("syncs at start", async () => {
    const h = harness([]);
    await h.settle();
    expect(h.calls).toEqual(["run"]);
    h.stop();
  });

  it("tries again with growing pauses while it cannot get through, and starts the pauses again on reconnect", async () => {
    const off: SyncOutcome = { state: "offline", pending: 3 };
    const h = harness([off, off, off, off]);
    await h.settle();
    expect(h.timers.map((t) => t.ms)).toEqual([5_000]);
    h.timers[0].fn();
    await h.settle();
    expect(h.timers.map((t) => t.ms)).toEqual([10_000]);
    h.timers[0].fn();
    await h.settle();
    expect(h.timers.map((t) => t.ms)).toEqual([20_000]);
    h.network(false);
    h.network(true); // the connection comes back: try at once, and the next pause is the shortest again
    await h.settle();
    expect(h.calls).toHaveLength(4);
    expect(h.timers.map((t) => t.ms)).toEqual([5_000]);
    h.stop();
  });

  it("syncs when the app comes back to the front, even if the network says offline (it is only a hint)", async () => {
    const h = harness([]);
    await h.settle();
    h.network(false);
    h.foreground();
    await h.settle();
    expect(h.calls).toEqual(["run", "run"]);
    h.stop();
  });

  it("does not retry by itself when the sign-in expired or the diary is someone else's: signing in starts it again", async () => {
    const h = harness([{ state: "needs-signin", pending: 2 }]);
    await h.settle();
    expect(h.timers).toEqual([]);
    h.stop();
  });

  it("tries again soon when something is still waiting after a run (repayments held back by the debts)", async () => {
    const h = harness([{ state: "synced", sent: 1, rejected: 0 }], 1);
    await h.settle();
    await h.settle();
    expect(h.timers.map((t) => t.ms)).toEqual([RETRY_BASE_MS]);
    h.stop();
  });

  it("stops everything when stopped (sign-out)", async () => {
    const h = harness([{ state: "offline", pending: 1 }]);
    await h.settle();
    h.stop();
    expect(h.timers).toEqual([]);
    expect(h.unsubscribed()).toBe(2);
    h.foreground();
    await h.settle();
    expect(h.calls).toEqual(["run"]);
  });

  it("a storage hiccup during a run is retried later, never fatal", async () => {
    const timers: number[] = [];
    const stop = startSyncTriggers({
      runCycle: async () => {
        throw new Error("disk busy");
      },
      pendingCount: async () => 0,
      subscribeNetwork: () => () => undefined,
      subscribeForeground: () => () => undefined,
      setTimer: (_fn, ms) => timers.push(ms),
      clearTimer: () => undefined,
    });
    await new Promise((r) => setTimeout(r, 0));
    expect(timers).toEqual([5_000]);
    stop();
  });

  it("the pause doubles and never passes 5 minutes", () => {
    expect([0, 1, 2, 3].map(nextRetryDelay)).toEqual([5_000, 10_000, 20_000, 40_000]);
    expect(nextRetryDelay(20)).toBe(RETRY_MAX_MS);
  });
});
