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

/** A harness whose cycles finish only when the test says so, to see what happens while one is running. */
function manual(pending = 0) {
  const runs: ((o: SyncOutcome | undefined) => void)[] = [];
  const outcomes: SyncOutcome[] = [];
  let network: (online: boolean) => void = () => undefined;
  let foreground: () => void = () => undefined;
  const timers: { fn: () => void; ms: number }[] = [];
  const triggers = startSyncTriggers({
    runCycle: () => new Promise<SyncOutcome | undefined>((resolve) => runs.push(resolve)),
    pendingCount: async () => pending,
    subscribeNetwork: (cb) => ((network = cb), () => undefined),
    subscribeForeground: (cb) => ((foreground = cb), () => undefined),
    onOutcome: (o) => outcomes.push(o),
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
  const settle = async () => {
    for (let i = 0; i < 5; i++) await new Promise((r) => setTimeout(r, 0));
  };
  /** finishes the oldest cycle still running */
  const finish = async (o: SyncOutcome | undefined) => {
    runs.shift()?.(o);
    await settle();
  };
  return { runs, outcomes, timers, triggers, settle, finish, network: (o: boolean) => network(o), foreground: () => foreground() };
}

const SENT: SyncOutcome = { state: "synced", sent: 1, rejected: 0 };

describe("a sync asked for after a change on the phone (request)", () => {
  it("runs a cycle at once when nothing is running", async () => {
    const h = manual();
    await h.finish({ state: "nothing" }); // the start cycle
    h.triggers.request();
    await h.settle();
    expect(h.runs).toHaveLength(1);
    await h.finish(SENT);
    expect(h.outcomes).toEqual([{ state: "nothing" }, SENT]);
    h.triggers();
  });

  it("3 quick requests while a cycle runs: that one cycle, then ONE follow-up, never more", async () => {
    const h = manual();
    await h.settle();
    expect(h.runs).toHaveLength(1); // the start cycle, still running
    h.triggers.request();
    h.triggers.request();
    h.triggers.request();
    await h.settle();
    expect(h.runs).toHaveLength(1); // nothing new starts while one runs
    await h.finish(SENT);
    expect(h.runs).toHaveLength(1); // the one follow-up
    await h.finish({ state: "nothing" });
    expect(h.runs).toHaveLength(0);
    expect(h.outcomes).toHaveLength(2);
    h.triggers();
  });

  it("with no signal it does nothing (the reconnect sends it)", async () => {
    const h = manual();
    await h.finish({ state: "nothing" });
    h.network(false);
    h.triggers.request();
    await h.settle();
    expect(h.runs).toHaveLength(0);
    h.network(true); // back: the reconnect tries
    await h.settle();
    expect(h.runs).toHaveLength(1);
    h.triggers();
  });

  it("while it is waiting out a pause after a failed try, it does not hammer: the timer tries", async () => {
    const h = manual();
    await h.finish({ state: "offline", pending: 1 });
    expect(h.timers.map((t) => t.ms)).toEqual([5_000]);
    h.triggers.request();
    h.triggers.request();
    await h.settle();
    expect(h.runs).toHaveLength(0);
    expect(h.timers.map((t) => t.ms)).toEqual([5_000]); // the pause is kept, not restarted
    h.triggers();
  });

  it("a follow-up asked for during a cycle that could not get through is dropped: the pause decides", async () => {
    const h = manual();
    await h.settle();
    h.triggers.request();
    await h.finish({ state: "offline", pending: 2 });
    expect(h.runs).toHaveLength(0);
    expect(h.timers.map((t) => t.ms)).toEqual([5_000]);
    h.triggers();
  });

  it("after the sign-in expired (or the diary is someone else's) it does nothing until signing in starts the sync again", async () => {
    for (const waiting of [{ state: "needs-signin", pending: 1 }, { state: "not-owner", pending: 1 }] as SyncOutcome[]) {
      const h = manual();
      await h.finish(waiting);
      h.triggers.request();
      await h.settle();
      expect(h.runs).toHaveLength(0);
      h.triggers();
    }
  });

  it("does nothing once stopped (signed out)", async () => {
    const h = manual();
    await h.finish({ state: "nothing" });
    h.triggers();
    h.triggers.request();
    await h.settle();
    expect(h.runs).toHaveLength(0);
  });

  it("a reconnect during a cycle is not lost: it runs right after, even if that cycle could not get through", async () => {
    const h = manual();
    await h.settle();
    h.network(false);
    h.network(true);
    await h.finish({ state: "offline", pending: 1 });
    expect(h.runs).toHaveLength(1);
    h.triggers();
  });
});
