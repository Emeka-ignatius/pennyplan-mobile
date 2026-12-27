import type { Account, Me } from "@/lib/queries/onboarding";
import { ApiProblem } from "@/lib/query/api";

import { CHANNELS } from "./channels";
import { isDone, NOTHING_DONE, runSettingUp, type SettingUpDeps, type SetupProgress, type SetupStep, type StepState } from "./setting-up";

const ME = { id: "u1", name: "Ada", language: "EN", incomePattern: null, onboardedAt: null, useFor: null, toursSeen: [] } as unknown as Me;
const opay = CHANNELS.find((c) => c.name === "OPay")!;
const cash = CHANNELS.find((c) => c.name === "Cash")!;
const offline = () => new ApiProblem({ status: 0, offline: true });

function fakeDeps(existing: Account[] = []) {
  const calls: string[] = [];
  const deps: SettingUpDeps = {
    saveMe: jest.fn(async (changes) => {
      calls.push(`me ${JSON.stringify(changes)}`);
      return { ...ME, ...changes } as Me;
    }),
    listAccounts: jest.fn(async () => {
      calls.push("list");
      return existing;
    }),
    createAccount: jest.fn(async (body) => {
      calls.push(`create ${body.name}`);
      return { id: `id-${body.name}`, name: body.name } as Account;
    }),
    readyCategories: jest.fn(async () => {
      calls.push("categories");
    }),
  };
  return { deps, calls };
}

function recorder() {
  const events: string[] = [];
  let last: SetupProgress = NOTHING_DONE;
  return {
    events,
    progress: () => last,
    hooks: { onStep: (s: SetupStep, st: StepState) => events.push(`${s} ${st}`), onProgress: (p: SetupProgress) => (last = p) },
  };
}

it("creates the places (skipping ones they have), reads the categories, then saves how money comes in LAST", async () => {
  const { deps, calls } = fakeDeps([{ id: "a1", name: "cash" } as Account]);
  const r = recorder();
  const out = await runSettingUp({ income: "DAILY", picked: [opay, cash] }, NOTHING_DONE, deps, r.hooks);
  expect(calls).toEqual(["list", "create OPay", "categories", `me ${JSON.stringify({ incomePattern: "DAILY" })}`]);
  expect(r.events).toEqual(["places working", "places done", "categories working", "categories done", "home working", "home done"]);
  expect(out.accounts).toEqual([
    { id: "a1", name: "cash" },
    { id: "id-OPay", name: "OPay" },
  ]);
  expect(out.me?.incomePattern).toBe("DAILY");
});

it("a step that stops says which, keeps what is done, and never saves how money comes in", async () => {
  const { deps } = fakeDeps();
  (deps.readyCategories as jest.Mock).mockRejectedValueOnce(offline());
  const r = recorder();
  await expect(runSettingUp({ income: "WEEKLY", picked: [opay] }, NOTHING_DONE, deps, r.hooks)).rejects.toMatchObject({ offline: true });
  expect(r.events).toEqual(["places working", "places done", "categories working", "categories stopped"]);
  expect(deps.saveMe).not.toHaveBeenCalled();
  expect(isDone(r.progress(), "places")).toBe(true);
  expect(isDone(r.progress(), "categories")).toBe(false);

  // again, from what was kept: only what did not finish
  const again = recorder();
  await runSettingUp({ income: "WEEKLY", picked: [opay] }, r.progress(), deps, again.hooks);
  expect(deps.listAccounts).toHaveBeenCalledTimes(1);
  expect(deps.createAccount).toHaveBeenCalledTimes(1);
  expect(again.events).toEqual(["categories working", "categories done", "home working", "home done"]);
});

it("a place cut off half way is never made twice: the retry reads the places again first", async () => {
  const made: Account[] = [];
  const { deps } = fakeDeps();
  (deps.listAccounts as jest.Mock).mockImplementation(async () => [...made]);
  (deps.createAccount as jest.Mock).mockImplementationOnce(async (b) => {
    made.push({ id: "id-OPay", name: b.name } as Account);
    return made[0];
  });
  (deps.createAccount as jest.Mock).mockRejectedValueOnce(offline());
  const r = recorder();
  await expect(runSettingUp({ income: "DAILY", picked: [opay, cash] }, NOTHING_DONE, deps, r.hooks)).rejects.toBeTruthy();
  await runSettingUp({ income: "DAILY", picked: [opay, cash] }, r.progress(), deps, recorder().hooks);
  expect((deps.createAccount as jest.Mock).mock.calls.map((c) => c[0].name)).toEqual(["OPay", "Cash", "Cash"]);
});

it("nothing picked: no place calls at all, and the step is still done", async () => {
  const { deps, calls } = fakeDeps();
  const r = recorder();
  await runSettingUp({ income: "MONTHLY", picked: [] }, NOTHING_DONE, deps, r.hooks);
  expect(calls).toEqual(["categories", `me ${JSON.stringify({ incomePattern: "MONTHLY" })}`]);
  expect(r.progress().accounts).toEqual([]);
});
