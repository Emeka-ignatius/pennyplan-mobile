# offline-sync (app) - CLAUDE.md
STRICT: yes

> Status: built (M6, 26 Dec 2026). Native twin of the web's `penny-plan/lib/offline-sync` (read its CLAUDE.md: every rule and change note there applies here too).

**STRICT module.** Do not change public interfaces, security behaviour or data handling without stating the change and the reason in the plan or PR description, and adding the note below.

## Purpose
Owns the diary on the phone (SQLite, `expo-sqlite`) and the two **outboxes** (entries, debts) that carry changes made offline to the API. A person must be able to log 20 entries with no signal, force-quit, reconnect, and see all 20 on another device with no duplicates (`acceptance.test.ts`). Losing an entry someone logged is the worst bug PennyPlan can have.

## Rules (must), the same as the web
- Every entry, debt and "borrowed more" gets a **client UUID** (`newId`) and is **committed to SQLite before any network call**, in one transaction with its outbox row.
- The outboxes are SQLite tables: they survive restart, crash, force-quit and power loss (WAL + `synchronous=FULL`, every write in a transaction).
- `syncOutbox` / `runSyncCycle` send **debts FIRST, then entries**, inside one lock. If debts cannot be sent at all (offline, 401), NO entries go that run; if only the debts call has trouble, ordinary entries go and repayments wait.
- An item leaves an outbox **only after the server acknowledged it** (in the same transaction that records the answer). A refused item stays with its error and attempts; it is not resent until the person changes it (the corrected version replaces it). Nothing is silently skipped.
- Retries are safe to repeat: the server dedupes by client UUID; a repeat answers "unchanged".
- Edits are **last write wins** by `clientUpdatedAt` (`nextTime` never goes backwards); "stale" takes the server's copy unless a newer change of ours is still queued.
- Catching up uses `GET /v1/entries/changes` since `entriesPulledUntil` (minus 5 minutes), page by page; `mergeServerEntries` never overwrites an entry with anything queued or a newer local edit; deletions made elsewhere arrive. Debts use `GET /v1/debts` + `mergeServerDebts` with the **`snapshotSynced`** rule.
- Business entries always send **both** `businessKind` and `businessCategory` (null for personal), checked by `lib/business/business-fields.ts` before queueing. The withdrawal twin is never made on the phone, and `editEntry`/`removeEntry` refuse it.
- A different person on the same phone: `switchOwner` parks the other person's unsent work in **its own SQLite file** `pennyplan-parked-<id>`, never sends it from the new account, and hands a person's parked work back when they sign in again.
- The saved business (`meta.business`), profile and **lookups** (`meta.categories`, `meta.accounts`: category and channel names; `meta.lastAccount`: the channel quick add used last; all in `lookups.ts`) are written only for the phone's owner and are cleared/parked by `clearLocalData` and `switchOwner`. `saveLookups` / `saveLastAccount` never claim an unclaimed phone. `lookups.ts` is the ONLY writer of these rows: nothing in `lib/queries` calls `meta.put`/`meta.get` (`lib/queries/add-lists.test.tsx` checks).
- After a screen saves a change in an outbox it calls `requestSync()` (lib/auth/phone.ts), never `sendNow`. It reaches `triggers.ts` `request()`: one cycle at a time (calls during a cycle become ONE follow-up), nothing with no signal, during a backoff pause, after `needs-signin`/`not-owner`, or once stopped.
- Money is integer kobo. "What is left" and the debt status are **never stored**; `listDebts`/`getDebtView` work them out with `lib/debts/debt-math.ts` (checksum-locked copy).
- The API is reached ONLY through `lib/query/api.ts` (`api.ts` here). An `ApiProblem` with `offline: true` is "no connection"; a 401 keeps the outbox and stops the run ("needs-signin").

## Where the phone differs from the web, and why
| Web | Phone | Why |
| --- | --- | --- |
| IndexedDB (Dexie), versions 1-3 | SQLite, schema version 1 via `PRAGMA user_version` (`schema.ts`) | One clean schema with everything the web reached in v3. Each later step is a new `Migration`, run in ONE transaction with its version number. Step 1 is pinned by a hash test. |
| Dexie transactions | `SqlDb` (`sql.ts`): one queue per database, `BEGIN IMMEDIATE`/`COMMIT`, nothing can interleave | `expo-sqlite`'s `withTransactionAsync` lets unrelated queries slip into a transaction. Inside `transaction(fn)` use ONLY the handle `fn` gets (the outer db would deadlock). |
| `navigator.locks` + in-flight map | `lock.ts`: a sync shares a running sync; `switchOwner`, `clearLocalData`, `prepareSignOut` wait for it, and a sync asked for during a switch answers "busy" | One JS runtime; the switch must never overlap a send. |
| `clearLocalData` always clears (callers check first) | **Refuses** with `UnsentWorkError` while either outbox holds anything, unless `{ discardUnsent: true }` (the explicit fallback: the person saw the number and chose it, or the account was deleted) | Makes "never clear without acknowledgement" a rule of the module, not of each caller. |
| `switchOwner`: copy out, clear, copy in (separate steps) | Copy out and verify; then ONE transaction: check nothing new was queued, clear, write the returning person's parked rows, bind owner; then delete their parked file. An older parked copy is overwritten only if all its unsent work is in the diary being parked. | Safe to stop at every step, and a write made during the switch can never be cleared unparked. |
| Owner checked by the screen hook (`ownerOk`) | `SyncOptions.userId` (a getter for the CURRENT session) is checked before every batch and every pull page: `not-owner` / `needs-signin` | The sign-in token is attached per request; a diary must never go out under another person's session. |
| Retry every 30 s while pending; `runSync()` after a save | `triggers.ts`: on start, reconnect, foreground, and `request()` after a save; backoff 5 s, 10 s, 20 s … max 5 min; none while signed out; one cycle at a time with one coalesced follow-up | 3G battery; network state is a hint only (reconnect and foreground always try). |
| `occurredAt` kept as given | Normalised to `toISOString()` on create/edit; an unreadable moment is refused | Day lists are SQL range queries over one format; same instant. |
| Fallback to `GET /v1/entries` when `/changes` is missing | Not carried | The app ships after `/changes`; a failed pull is quiet and resumes. |

## Files
`sql.ts` (queue, transactions, driver interface) · `schema.ts` (migrations) · `db.ts` (types from the generated schema, `PennyPlanDb.open`, table helpers) · `outbox.ts` (entries: create/edit/remove/restore, counts) · `debts.ts` / `debts-server.ts` · `sync.ts` (`syncOutbox`, `runOutbox`) · `hydrate.ts` / `pull.ts` · `owner.ts` (bind, switch, park, clear, profile) · `saved-business.ts` · `cycle.ts` (`runSyncCycle`, `claimPhone`, `prepareSignOut`, `rememberBusiness`) · `read.ts` (screen reads) · `triggers.ts` (when to sync, `request()`) · `lookups.ts` (`saveLookups`, `loadLookups`: category and channel names; `saveLastAccount`, `loadLastAccount`) · `lock.ts` · `api.ts` (the API doors) · `runtime.ts` (expo-sqlite driver, `getDb`, expo-network, AppState, `startOfflineSync`, `sendNow`, `watchNetwork`). Only `runtime.ts` touches native modules.

## Data (SQLite, file `pennyplan.db`; parked: `pennyplan-parked-<id>.db`)
`entries`, `outbox` (seq AUTOINCREMENT, payload JSON exactly as queued, status pending|rejected, attempts, error JSON, format), `debts`, `debt_increases`, `debt_outbox`, `meta` (`ownerId`, `profileName`, `profileLang`, `business`, `entriesPulledUntil`, `categories`, `accounts`, `lastAccount`). Booleans are 0/1, money integer kobo, moments ISO strings, days `YYYY-MM-DD`.

## Never
- **Never drop an unsynced entry.** Not on error, crash, force-quit, schema change, logout, or a different person signing in.
- Never clear an outbox or the store without the server's acknowledgement (or the explicit `discardUnsent` fallback).
- Never edit a shipped migration; never rewrite a queued payload; never DROP a table holding rows without copying them in the same step.
- Never send while the diary belongs to someone other than the current session.
- Never call the outer `db` inside `db.transaction(fn)`; never write SQL in a screen.
- Never trust the network state: it is a hint.

## Testing
Every web test has a twin here (`sync`, `sync-debts`, `debts`, `hydrate`, `pull`, `migration`, `business`, `saved-business`), plus `acceptance`, `owner`, `cycle`, `triggers`, `read`, `sql`, `api`, `runtime`. Tests use the **real SQLite engine** (`better-sqlite3`, dev only) on temporary files behind the same `SqlDriver` interface (`test/sqlite-driver.ts`), so restart = close and reopen, `crash()` drops files without COMMIT, and `failNext(regex)` injects a failure. `test/fake-server.ts` dedupes like the API. Each key rule was proven by breaking it on purpose (M6 report).

## Change notes
- **26 Dec 2026 (sync-core):** (1) `startSyncTriggers` / `startOfflineSync` now return `SyncTriggers` (the stop function with `request()` attached; calling it still stops everything). Runs never overlap: anything asked for during a cycle becomes one follow-up; a reconnect/foreground follow-up always runs, a request follow-up only after a cycle that got through. Why: a save made with an empty outbox waited for the next foreground/reconnect. (2) `SyncOutcome` "nothing" gained optional `pulled` (set by `runSyncCycle` only when the catch-up changed something), so the app refreshes `keys.derived` only after a cycle that sent or pulled. (3) New `lookups.ts`: category/channel names in two `meta` rows, owner-only, cleared and parked with the diary (no schema change). (4) `sendNow` is documented as not for screens (it bypasses the sync mark and needs-signin handling). No change to what is sent, when an item leaves an outbox, or to switching person.
- **26 Dec 2026 (integration):** `lookups.ts`, additive only. (1) `SavedCategory` gained `parentId` (string or null), so quick add can group categories with no signal; a copy saved without it reads as null (top level). (2) New `saveLastAccount(db, userId, accountId)` / `loadLastAccount(db)` for `meta.lastAccount`, with the same owner check as `saveLookups` (returns false, writes nothing, unless the phone already belongs to `userId`). Why: quick add (`lib/queries/add-lists.ts`) kept its own copies of `meta.categories` / `meta.accounts` in a different shape and wrote `meta.lastAccount` with no owner check, colliding with `saveLookups`; it now goes through `lookups.ts`, the only writer. Still names only, never balances. No schema change; clearing and parking are unchanged (the whole `meta` table moves with the person).
- **28 Dec 2026 (session-expired):** `outbox.ts`, additive and read only. New `waitingEntries(db, limit = 2)`: entries not yet on the server (`deleted = 0 AND synced = 0`, waiting or refused, personal and business), newest first. Why: the "Please sign in" screen (P5-SessionExpired) lists a few of the entries kept on the phone so the person sees nothing was lost. It writes nothing, and changes nothing about what is sent or when an item leaves the outbox.

## Related
Root `CLAUDE.md`; web `penny-plan/lib/offline-sync/CLAUDE.md`; spec `penny-plan/docs/v2/SPEC_MOBILE_APP_Latest.md` 4.2 and 13.2; API `src/modules/ledger/CLAUDE.md`, `src/modules/debts/CLAUDE.md`.
