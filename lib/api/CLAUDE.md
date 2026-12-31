# api client - CLAUDE.md
STRICT: yes

**STRICT module.** Do not change public interfaces, security behaviour or data handling without stating the change and the reason in the plan or PR description.

## Purpose
The single, typed way the app calls `pennyplan-api`. Types are **generated** from the API's OpenAPI spec so the API, the web and the app can never drift. Mirrors the web's `lib/api/CLAUDE.md`.

## Rules (must)
- `schema.d.ts` is **generated**. Regenerate it with `pnpm api:generate` (reads `../penny-plan-backend/openapi/openapi.json`; `OPENAPI_SOURCE` overrides); commit the result.
- Call the API only through `createApiClient()` in `index.ts`, and from feature code only through the shared instance in `lib/query/api.ts`.
- Regenerate whenever the API's contract changes, in the same change as the code that uses it. The API change ships first (one repo at a time).
- Read the base URL from `EXPO_PUBLIC_API_URL`; never hard-code a host.

## Never
- **Never hand-edit `schema.d.ts`.** If a type is wrong, fix the API and regenerate.
- Never hand-write or copy a request/response type that the API already defines.
- Never call the API with raw `fetch` from feature code.
- Never put tokens or secrets in this folder. The sign-in token lives in `expo-secure-store` only and is attached by the auth hook in `lib/query/api.ts` (M5).

## Interfaces
`createApiClient(baseUrl?)` returns an `openapi-fetch` client typed by `paths`. `apiBaseUrl()` reads and trims `EXPO_PUBLIC_API_URL`.

## Data
None stored here.

## Testing
`pnpm typecheck` must pass after regeneration; a contract change that breaks a caller must fail the typecheck, which is the point of generating the types.

## Change notes
- **28 Dec 2026 (device fix):** `createApiClient` no longer sets `cache: "no-store"`; it sends the request header `Cache-Control: no-store` instead (same in `lib/auth/auth-api.ts`, `lib/query/upload.ts`, `lib/query/download.ts`). Why: React Native's fetch carries out `cache: "no-store"` by adding `_=<time>` to every GET address, and the API's strict query checks (`/v1/insights/summary`, `/v1/business/summary`, the export) refused the unknown key with 400, so Insights always showed "These numbers need a connection". Still never from a cache (the phone's HTTP layer honours the header). No change to auth, cookies (`credentials: "omit"`) or types.
- **29 Dec 2026 (business sells):** `schema.d.ts` regenerated with `pnpm api:generate` from `penny-plan-backend/openapi/openapi.json` at backend feat/mobile `acf71af` (merge of feat/business-sells). The only change: `sells` (FOOD | FASHION | BEAUTY | PHONES_GADGETS | PROVISIONS | SERVICES | OTHER) is required on `CreateBusinessRequest`, optional (never null) on `UpdateBusinessRequest`, and on `BusinessResponse` (null for a business set up before it was asked). Why: business setup asks what the business sells so the Add sheet can suggest what was sold (owner decision 29 Dec 2026). Nothing hand-edited; no change to the client, auth or headers.
- **30 Dec 2026 (eight more business cost categories):** `schema.d.ts` regenerated with `pnpm api:generate` from `penny-plan-backend/openapi/openapi.json` at backend feat/mobile `72168c4` (merge of feat/business-categories). The only change: the `businessCategory` enum (on `EntryResponse`, the create, update and sync entry requests, and the business summary's `CategoryCost.category`) gains SPOILAGE, DELIVERY, ELECTRICITY, WATER, DATA_AIRTIME, REPAIRS, SUPPLIES and LEVIES, in the API's order (18 values). Why: the owner asked for more cost categories so fewer business costs fall to Other (SPOILAGE is cost of goods with STOCK and PACKAGING; the rest are running costs). Old values unchanged, so entries saved by older apps still read. Nothing hand-edited; no change to the client, auth or headers.

## Related
Root `CLAUDE.md`; web `penny-plan/lib/api/CLAUDE.md`; API root `CLAUDE.md` (OpenAPI section); spec `SPEC_MOBILE_APP_Latest.md` section 2.
