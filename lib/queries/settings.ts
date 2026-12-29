import { useQuery, type QueryClient } from "@tanstack/react-query";

import type { components } from "@/lib/api/schema";
import { FROM_MY_BUSINESS_CATEGORY_ID } from "@/lib/business/business-fields";
import type { Lang } from "@/lib/lang";
import { api, unwrap } from "@/lib/query/api";
import { keys } from "@/lib/query/keys";

import { accountsQuery, categoriesQuery } from "./lookups";
import { saveMe, type Me } from "./onboarding";

/**
 * The Settings screens' API doors, each wrapped once (mirroring the web's lib/queries/notifications.ts, consents.ts,
 * accounts.ts, whatsapp.ts and the language part of me.ts). Reads are hooks, writes are plain functions; the screen
 * refreshes the matching key after a write. Other screens that need one of these (e.g. the money places for a picker)
 * import it from here rather than wrapping the endpoint again.
 */

export type Pref = components["schemas"]["PrefResponse"];
export type NotificationType = Pref["type"];
export type Channel = Pref["channels"][number];
export type QuietHours = Pref["quietHours"];
export type PrefChanges = components["schemas"]["UpdatePrefRequest"];
export type Consent = components["schemas"]["ConsentResponse"];
export type ConsentPurpose = Consent["purpose"];
export type MoneyPlace = components["schemas"]["AccountResponse"];
export type MoneyPlaceType = MoneyPlace["type"];
export type MoneyPlaceInput = components["schemas"]["CreateAccountRequest"];
export type WhatsAppLink = components["schemas"]["WhatsAppLinkResponse"];
export type NotificationTest = components["schemas"]["NotificationTestResponse"];
export type ManagedCategory = components["schemas"]["CategoryResponse"];
export type CategoryKind = ManagedCategory["kind"];
export type NewCategory = components["schemas"]["CreateCategoryRequest"];

// ---------------------------------------------------------------------------------------------- reminders

export const notificationPrefsQuery = {
  queryKey: keys.notificationPrefs,
  queryFn: () => unwrap(api.GET("/v1/notifications/preferences")),
  retry: 1,
  staleTime: 60_000,
};

/** GET /v1/notifications/preferences: one entry per kind of notice, with sensible defaults until changed. */
export const useNotificationPrefs = () => useQuery(notificationPrefsQuery);

/** PATCH /v1/notifications/preferences/{type}: switch one on or off, choose where it goes, its time, quiet hours. */
export const updateNotificationPref = (type: NotificationType, changes: PrefChanges) => unwrap(api.PATCH("/v1/notifications/preferences/{type}", { params: { path: { type } }, body: changes }));

/**
 * POST /v1/notifications/test: send one test notice to each of this person's phones (and one test email) right now, and
 * say for each whether it went. A 429 means one was sent a moment ago. Never asks for notification permission: that is
 * only ever the "Reminders on this phone" switch (lib/push).
 */
export const sendTestNotification = (): Promise<NotificationTest> => unwrap(api.POST("/v1/notifications/test"));

// ---------------------------------------------------------------------------------------------- privacy choices

/** The consent version the web records (lib/queries/consents.ts); kept the same so both show the same history. */
export const CONSENT_VERSION = "2026-10";

export const consentsQuery = {
  queryKey: keys.consents,
  queryFn: () => unwrap(api.GET("/v1/me/consents")),
  retry: 1,
  staleTime: 5 * 60_000,
};

/** GET /v1/me/consents: one entry per purpose. Nothing is agreed to until the person says yes. */
export const useConsents = () => useQuery(consentsQuery);

/** PUT /v1/me/consents/{purpose}: say yes or no to one thing. */
export const setConsent = (purpose: ConsentPurpose, granted: boolean) => unwrap(api.PUT("/v1/me/consents/{purpose}", { params: { path: { purpose } }, body: { granted, version: CONSENT_VERSION } }));

// ---------------------------------------------------------------------------------------------- where money lives

/** The places in use (archived ones left out), with their kind and starting amount. Module-level, so the result stays the same object. */
const placesInUse = (rows: MoneyPlace[]) => rows.filter((a) => !a.archivedAt);

/** A view of the ONE GET /v1/accounts query (`accountsQuery` in lib/queries/lookups.ts, `keys.accounts`), never a second fetch. */
export const moneyPlacesQuery = { ...accountsQuery, select: placesInUse, retry: 1 };

/** GET /v1/accounts: the labels a person keeps for where their money lives (banks, wallets, cash, ajo). Not bank links. */
export const useMoneyPlaces = () => useQuery(moneyPlacesQuery);

/** POST /v1/accounts */
export const createMoneyPlace = (body: MoneyPlaceInput) => unwrap(api.POST("/v1/accounts", { body }));

/** PATCH /v1/accounts/{id} */
export const updateMoneyPlace = (id: string, body: Partial<MoneyPlaceInput>) => unwrap(api.PATCH("/v1/accounts/{id}", { params: { path: { id } }, body }));

/** DELETE /v1/accounts/{id}: hides it; entries already logged keep it. */
export const removeMoneyPlace = (id: string) => unwrap(api.DELETE("/v1/accounts/{id}", { params: { path: { id } } }));

// ---------------------------------------------------------------------------------------------- WhatsApp, language

export const whatsappLinkQuery = {
  queryKey: keys.whatsapp,
  queryFn: () => unwrap(api.GET("/v1/whatsapp/link")),
  retry: 1,
  staleTime: 60_000,
  // While a code is waiting, read again every few seconds (as the web does), so the page turns to "linked" the moment the message arrives.
  refetchInterval: (query: { state: { data?: WhatsAppLink } }) => (query.state.data?.pending ? 3000 : false),
};

/** GET /v1/whatsapp/link: whether WhatsApp is set up on the server, whether this person agreed, a linked number (masked), or a waiting code. */
export const useWhatsAppLink = () => useQuery(whatsappLinkQuery);

/** POST /v1/whatsapp/link: a fresh code to send from the number to link (the answer carries the wa.me link with the message written). */
export const startWhatsAppLink = () => unwrap(api.POST("/v1/whatsapp/link"));

/** DELETE /v1/whatsapp/link: forget the linked number (safe to repeat). */
export const unlinkWhatsApp = () => unwrap(api.DELETE("/v1/whatsapp/link"));

/** PATCH /v1/me { language }: the API's own value (EN, PCM, YO, IG, HA), the same the web sends; nothing to map. */
export const updateLanguage = (language: Lang) => unwrap(api.PATCH("/v1/me", { body: { language } }));

// ---------------------------------------------------------------------------------------------- profile

/** The name, through the one PATCH /v1/me wrapper (`saveMe`, lib/queries/onboarding.ts). */
export const updateName = (name: string): Promise<Me> => saveMe({ name });

// ---------------------------------------------------------------------------------------------- categories

/** Every category a person can see in Settings: the built-in ones and their own. "From my business" (a business withdrawal's personal side) is not one they manage. */
const managedCategories = (rows: ManagedCategory[]) => rows.filter((c) => c.id !== FROM_MY_BUSINESS_CATEGORY_ID);

/** A view of the ONE GET /v1/categories query (`categoriesQuery` in lib/queries/lookups.ts, `keys.categories`), never a second fetch. */
export const managedCategoriesQuery = { ...categoriesQuery, select: managedCategories, retry: 1 };

/** GET /v1/categories with which are built in (`isDefault`), for the Categories screen and the hub's "2 of your own". */
export const useManagedCategories = () => useQuery(managedCategoriesQuery);

/** How many categories are the person's own (the hub row's line). */
export const ownCount = (rows: readonly Pick<ManagedCategory, "isDefault">[]): number => rows.filter((c) => !c.isDefault).length;

/** POST /v1/categories: one of their own, optionally under another of the same kind. */
export const createCategory = (body: NewCategory) => unwrap(api.POST("/v1/categories", { body }));

/** PATCH /v1/categories/{id}: rename one of their own (built-in ones cannot be changed). */
export const renameCategory = (id: string, name: string) => unwrap(api.PATCH("/v1/categories/{id}", { params: { path: { id } }, body: { name } }));

/** DELETE /v1/categories/{id}: hides it; entries already logged keep it. There is no way to bring it back, so the screen asks first. */
export const removeCategory = (id: string) => unwrap(api.DELETE("/v1/categories/{id}", { params: { path: { id } } }));

/**
 * After any category change: read GET /v1/categories again through lookups.ts's `categoriesQuery` (the only writer of the
 * names saved on the phone), so quick add, Activity and budgets see the new names, then re-read that saved copy.
 */
export async function refreshCategories(queryClient: QueryClient): Promise<void> {
  await queryClient.invalidateQueries({ queryKey: keys.categories });
  await queryClient.invalidateQueries({ queryKey: keys.savedLookups });
}
