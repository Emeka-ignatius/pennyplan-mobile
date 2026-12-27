import type { QueryClient } from "@tanstack/react-query";

import { friendlyError, type Lang } from "@/lib/messages/messages";
import { createAccount, listAccounts, saveMe, type Me, type MeChanges } from "@/lib/queries/onboarding";
import { ApiProblem } from "@/lib/query/api";
import { keys } from "@/lib/query/keys";

import { channelsToCreate, type Channel } from "./channels";
import type { UseFor } from "./setup-path";

/**
 * What each setup screen saves, in the same calls and order as the web's onboarding flow. Kept apart from the screens so
 * the order is tested without a phone. The Business agent's screens use `markOnboarded` and `finishSetup` too.
 */
type Income = NonNullable<MeChanges["incomePattern"]>;
type Language = NonNullable<MeChanges["language"]>;

export interface SetupApi {
  saveMe: typeof saveMe;
  listAccounts: typeof listAccounts;
  createAccount: typeof createAccount;
}
const REAL: SetupApi = { saveMe, listAccounts, createAccount };

/**
 * Screen 1: name, language and (where Business mode is on) what they use PennyPlan for, saved together. The answer goes
 * into the `keys.me` cache: it never finishes setup (no income pattern, no stamp), so the gate stays on setup.
 */
export async function saveAboutYou(queryClient: QueryClient, input: { name: string; language: Language; useFor: UseFor | null }, deps: SetupApi = REAL) {
  const me = await deps.saveMe({ name: input.name.trim(), language: input.language, ...(input.useFor && { useFor: input.useFor }) });
  queryClient.setQueryData(keys.me, me);
  return me;
}

/**
 * The end of the personal setup (screen 3, or "your own money" for Both): create the places picked that the person does
 * not have yet (read fresh, so a retry never duplicates one), then save how money comes in, LAST: that is what finishes
 * setup on the server. Not put into `keys.me`, so the person still sees the first-entry screen (see `finishSetup`).
 */
export async function savePersonalMoney(input: { income: Income; picked: Channel[] }, deps: SetupApi = REAL): Promise<{ accounts: SavedAccount[]; me: Me }> {
  const accounts = await addPlaces(input.picked, deps);
  const me = await saveIncome(input.income, deps);
  return { accounts, me };
}

/**
 * The first half of `savePersonalMoney`: the places picked that the person does not have yet, created one by one after a
 * fresh read (so running it again after a cut-off creates none twice). Nothing picked: no call at all. Returns every
 * place the person has that was read or made.
 */
export async function addPlaces(picked: Channel[], deps: Pick<SetupApi, "listAccounts" | "createAccount"> = REAL): Promise<SavedAccount[]> {
  const accounts: SavedAccount[] = picked.length ? (await deps.listAccounts()).map(({ id, name }) => ({ id, name })) : [];
  for (const c of channelsToCreate(picked, accounts)) {
    const made = await deps.createAccount({ name: c.name, type: c.type });
    accounts.push({ id: made.id, name: made.name });
  }
  return accounts;
}

/** The second half: how money comes in, saved LAST, which finishes setup on the server (not put into `keys.me`). */
export const saveIncome = (income: Income, deps: Pick<SetupApi, "saveMe"> = REAL): Promise<Me> => deps.saveMe({ incomePattern: income });

/** A place the person has, as the first-spend step needs it (to tag the spend and show its name). */
export interface SavedAccount {
  id: string;
  name: string;
}

/**
 * The account the first spend is tagged with when the words name none: only when exactly one place was picked. With
 * several, a guess would record the wrong one (the web's rule).
 */
export function preferredAccountId(picked: Channel[], accounts: SavedAccount[]): string | null {
  if (picked.length !== 1) return null;
  const name = picked[0].name.trim().toLowerCase();
  return accounts.find((a) => a.name.trim().toLowerCase() === name)?.id ?? null;
}

/** Business only: once the business exists, setup is finished (the server stamps the time). For the Business agent. */
export const markOnboarded = (deps: Pick<SetupApi, "saveMe"> = REAL) => deps.saveMe({ onboarded: true });

/**
 * The very end of setup (after the first entry, or "I'll do it later"): the gate moves to the tabs by itself. Never
 * navigate by hand. `finished` is the person as the server answered the save that finished setup: it goes into
 * `keys.me` at once, so the gate moves even with no signal now (the refresh then waits for one). Today's numbers depend
 * on how money comes in, so they are read again too.
 */
export function finishSetup(queryClient: QueryClient, finished?: Me | null): Promise<unknown> {
  if (finished) queryClient.setQueryData(keys.me, finished);
  return Promise.all([queryClient.invalidateQueries({ queryKey: keys.me }), queryClient.invalidateQueries({ queryKey: keys.derived }), queryClient.invalidateQueries({ queryKey: keys.accounts })]);
}

/**
 * The words for a save that did not go through. With no signal: what was chosen is still here, try again (the
 * catalogue's offline words promise entries saved on the phone, which is not true of a setup answer).
 */
export function setupProblem(error: unknown, lang: Lang, couldNotSave: string): string {
  if (error instanceof ApiProblem && error.offline) return couldNotSave;
  const message = friendlyError(error, lang);
  return `${message.title}. ${message.body}`;
}
