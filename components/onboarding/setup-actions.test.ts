import { QueryClient } from "@tanstack/react-query";

import { onboardingCopy } from "@/lib/messages/onboarding-copy";
import type { Account, Me } from "@/lib/queries/onboarding";
import { ApiProblem } from "@/lib/query/api";
import { keys } from "@/lib/query/keys";

import { CHANNELS } from "./channels";
import { finishSetup, markOnboarded, preferredAccountId, saveAboutYou, savePersonalMoney, setupProblem, type SetupApi } from "./setup-actions";

const ME = { id: "u1", name: "Ada", language: "EN", incomePattern: null, onboardedAt: null, useFor: null, toursSeen: [] } as unknown as Me;
const opay = CHANNELS.find((c) => c.name === "OPay")!;
const cash = CHANNELS.find((c) => c.name === "Cash")!;
const account = (id: string, name: string) => ({ id, name }) as Account;

function fakeApi(existing: Account[] = []) {
  const calls: string[] = [];
  const api: SetupApi = {
    saveMe: jest.fn(async (changes) => {
      calls.push(`me ${JSON.stringify(changes)}`);
      return { ...ME, ...changes } as Me;
    }),
    listAccounts: jest.fn(async () => {
      calls.push("list");
      return existing;
    }),
    createAccount: jest.fn(async (body) => {
      calls.push(`create ${body.name} ${body.type}`);
      return account(`id-${body.name}`, body.name);
    }),
  };
  return { api, calls };
}

describe("screen 1: about you", () => {
  it("saves name, language and the answer together, and keeps the gate on setup", async () => {
    const { api, calls } = fakeApi();
    const client = new QueryClient();
    await saveAboutYou(client, { name: "  Ada ", language: "PCM", useFor: "BOTH" }, api);
    expect(calls).toEqual([`me ${JSON.stringify({ name: "Ada", language: "PCM", useFor: "BOTH" })}`]);
    expect(client.getQueryData<Me>(keys.me)).toMatchObject({ name: "Ada", incomePattern: null });
    client.clear();
  });
  it("sends no answer where Business mode is not offered", async () => {
    const { api } = fakeApi();
    const client = new QueryClient();
    await saveAboutYou(client, { name: "Ada", language: "EN", useFor: null }, api);
    client.clear();
    expect(api.saveMe).toHaveBeenCalledWith({ name: "Ada", language: "EN" });
  });
});

describe("the end of the personal setup", () => {
  it("creates the places first, skipping ones they have, and saves how money comes in LAST", async () => {
    const { api, calls } = fakeApi([account("a1", "cash")]);
    const out = await savePersonalMoney({ income: "DAILY", picked: [opay, cash] }, api);
    expect(calls).toEqual(["list", "create OPay WALLET", `me ${JSON.stringify({ incomePattern: "DAILY" })}`]);
    expect(out.accounts).toEqual([
      { id: "a1", name: "cash" },
      { id: "id-OPay", name: "OPay" },
    ]);
    expect(out.me.incomePattern).toBe("DAILY");
  });
  it("never saves how money comes in when a place could not be made (so a retry starts clean)", async () => {
    const { api } = fakeApi();
    (api.createAccount as jest.Mock).mockRejectedValueOnce(new ApiProblem({ status: 0, offline: true }));
    await expect(savePersonalMoney({ income: "WEEKLY", picked: [opay] }, api)).rejects.toMatchObject({ offline: true });
    expect(api.saveMe).not.toHaveBeenCalled();
  });
  it("with nothing picked, asks for no accounts at all", async () => {
    const { api, calls } = fakeApi();
    await savePersonalMoney({ income: "IRREGULAR", picked: [] }, api);
    expect(calls).toEqual([`me ${JSON.stringify({ incomePattern: "IRREGULAR" })}`]);
  });
});

it("business only: the stamp is a plain 'onboarded: true' (the server sets the time)", async () => {
  const { api } = fakeApi();
  await markOnboarded(api);
  expect(api.saveMe).toHaveBeenCalledWith({ onboarded: true });
});

describe("finishing", () => {
  it("puts the finished person in the cache at once (the gate moves even offline) and reads them again", async () => {
    const client = new QueryClient();
    client.setQueryData(keys.me, ME);
    const spy = jest.spyOn(client, "invalidateQueries");
    await finishSetup(client, { ...ME, incomePattern: "DAILY" } as Me);
    expect(client.getQueryData<Me>(keys.me)?.incomePattern).toBe("DAILY");
    expect(spy).toHaveBeenCalledWith({ queryKey: keys.me });
    expect(spy).toHaveBeenCalledWith({ queryKey: keys.derived });
    client.clear(); // no cache timer left running after the file
  });
});

it("tags the first spend with a place only when exactly one was picked", () => {
  const accounts = [
    { id: "a1", name: "OPay" },
    { id: "a2", name: "Cash" },
  ];
  expect(preferredAccountId([opay], accounts)).toBe("a1");
  expect(preferredAccountId([opay, cash], accounts)).toBeNull();
  expect(preferredAccountId([], accounts)).toBeNull();
});

describe("a save that did not go through", () => {
  it("with no signal, says what was chosen is still here (not the 'saved on your phone' words)", () => {
    expect(setupProblem(new ApiProblem({ status: 0, offline: true }), "EN", onboardingCopy.couldNotSave)).toBe(onboardingCopy.couldNotSave);
  });
  it("otherwise uses the kind catalogue words", () => {
    const words = setupProblem(new ApiProblem({ status: 500 }), "EN", onboardingCopy.couldNotSave);
    expect(words).not.toBe(onboardingCopy.couldNotSave);
    expect(words.length).toBeGreaterThan(10);
  });
});
