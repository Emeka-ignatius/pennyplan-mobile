import { useQuery } from "@tanstack/react-query";

import type { components } from "@/lib/api/schema";
import { api, unwrap } from "@/lib/query/api";
import { keys } from "@/lib/query/keys";

import { accountsQuery } from "./lookups";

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
};

/** GET /v1/whatsapp/link: whether WhatsApp is set up on the server, and whether this person's number is linked. */
export const useWhatsAppLink = () => useQuery(whatsappLinkQuery);

/** PATCH /v1/me { language }: only English and Pidgin are offered in the app (spec 13.3). */
export const updateLanguage = (language: "EN" | "PCM") => unwrap(api.PATCH("/v1/me", { body: { language } }));
