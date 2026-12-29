import type { QueryClient } from "@tanstack/react-query";

import type { Me, MeChanges } from "@/lib/queries/onboarding";
import { categoriesQuery } from "@/lib/queries/lookups";

import type { Channel } from "./channels";
import { addPlaces, saveIncome, type SavedAccount, type SetupApi } from "./setup-actions";

/**
 * The work behind the Setting up screen (P1-SettingUp), with nothing on screen in it, so the order is tested without a
 * phone. Three steps, each one row of the screen's checklist, run one after the other:
 *
 *   places      create the places picked that the person does not have yet ("Adding OPay, Access and Cash")
 *   categories  read the categories once, which also keeps their names on the phone for no signal ("Setting up your categories")
 *   home        save how money comes in, LAST: that finishes setup on the server and answers with the person ("Building your Home")
 *
 * The calls and their order are those of the channels screen before this screen existed (`savePersonalMoney`), with the
 * category read added between them. Nothing goes into `keys.me`: the first-spend screen still comes next, and it ends
 * setup with `finishSetup`.
 *
 * A step that stops (no signal, a server problem) throws; the steps already done keep their result in `SetupProgress`,
 * so running again with it does only what did not finish.
 */
type Income = NonNullable<MeChanges["incomePattern"]>;

export const SETUP_STEPS = ["places", "categories", "home"] as const;
export type SetupStep = (typeof SETUP_STEPS)[number];
export type StepState = "waiting" | "working" | "done" | "stopped";

/** What each finished step gave. A step is done when its result is not null. */
export interface SetupProgress {
  accounts: SavedAccount[] | null;
  categories: true | null;
  me: Me | null;
}

export const NOTHING_DONE: SetupProgress = { accounts: null, categories: null, me: null };

export const isDone = (progress: SetupProgress, step: SetupStep): boolean =>
  (step === "places" ? progress.accounts : step === "categories" ? progress.categories : progress.me) !== null;

export interface SettingUpDeps extends SetupApi {
  /** reads the categories (a fresh enough copy already held counts) */
  readyCategories: () => Promise<unknown>;
}

/** The categories read the real screen uses: the shared `categoriesQuery`, so Home and quick add find them waiting. No retries here: the person's "Try again" is the retry. */
export const readCategoriesWith = (queryClient: QueryClient) => () => queryClient.fetchQuery({ ...categoriesQuery, retry: false });

/**
 * What the work is given. The personal path and Both: how money comes in, saved last (`saveIncome`). My business: no income
 * question; `finish` stamps setup as finished instead (or hands back the stamp the business screen already got).
 */
export type SettingUpInput = { picked: Channel[]; income: Income; finish?: undefined } | { picked: Channel[]; income?: Income | null; finish: () => Promise<Me> };

/**
 * Runs every step not done yet, in order, telling `onStep` as each starts and ends. Resolves with all three results;
 * throws the first problem, after telling `onStep` which step stopped (the later ones stay "waiting"). `progress` is
 * updated as each step finishes (through `onProgress`), so the caller keeps what is done even when a later step stops.
 */
export async function runSettingUp(
  input: SettingUpInput,
  start: SetupProgress,
  deps: SettingUpDeps,
  hooks: { onStep: (step: SetupStep, state: StepState) => void; onProgress: (progress: SetupProgress) => void },
): Promise<SetupProgress> {
  let progress = start;
  const step = async <K extends keyof SetupProgress>(id: SetupStep, key: K, work: () => Promise<NonNullable<SetupProgress[K]>>) => {
    if (progress[key] !== null) return;
    hooks.onStep(id, "working");
    try {
      const result = await work();
      progress = { ...progress, [key]: result };
      hooks.onProgress(progress);
      hooks.onStep(id, "done");
    } catch (error) {
      hooks.onStep(id, "stopped");
      throw error;
    }
  };
  await step("places", "accounts", () => addPlaces(input.picked, deps));
  await step("categories", "categories", async () => {
    await deps.readyCategories();
    return true as const;
  });
  await step("home", "me", () => (input.finish ? input.finish() : saveIncome(input.income, deps)));
  return progress;
}

