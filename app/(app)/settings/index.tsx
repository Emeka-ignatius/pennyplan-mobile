import { router } from "expo-router";
import { useState } from "react";
import { Linking, Pressable, View } from "react-native";

import { AppearanceRow } from "@/components/settings/appearance-row";
import { BusinessSettingsRow } from "@/components/settings/business-slot";
import { BellRing, Info, LifeBuoy, MessageCircle, Shapes, Wallet } from "@/components/settings/icons";
import { LanguageSheet } from "@/components/settings/language-sheet";
import { SectionTitle, SettingsPage, useSettingsLang } from "@/components/settings/parts";
import { initials, remindersOn } from "@/components/settings/settings-logic";
import { WidgetAmountsRow } from "@/components/settings/widget-amounts-row";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ChevronRight, Languages, ShieldCheck, Smartphone } from "@/components/ui/icons";
import { ListRow } from "@/components/ui/list-row";
import { Skeleton } from "@/components/ui/skeleton";
import { Text } from "@/components/ui/text";
import { webUrl } from "@/lib/auth/config";
import { useSignOut } from "@/lib/auth/use-sign-out";
import { homeCopy } from "@/lib/messages/copy";
import { settingsCopy } from "@/lib/messages/settings-copy";
import { settingsNativeCopy } from "@/lib/messages-native/settings-copy";
import { currentAppVersion } from "@/lib/queries/app-version";
import { useMe } from "@/lib/queries/me";
import { useOnThisPhone } from "@/lib/queries/on-this-phone";
import { ownCount, useManagedCategories, useMoneyPlaces, useNotificationPrefs, useWhatsAppLink } from "@/lib/queries/settings";
import { usePalette } from "@/theme/palette";

/**
 * Settings (P5-Settings), as one list: who you are, your money, the app. Each row says what it is set to now, so most
 * of the time you do not have to open it. Every row is backed by something real; nothing is a switch that does nothing.
 * Appearance (System · Light · Dark) sits first under "The app", as drawn. "Sign out" keeps lib/auth's own order (`useSignOut`).
 */
export default function Settings() {
  const { colour } = usePalette();
  const lang = useSettingsLang();
  const t = settingsCopy(lang);
  const n = settingsNativeCopy(lang);
  const me = useMe();
  const prefs = useNotificationPrefs();
  const places = useMoneyPlaces();
  const categories = useManagedCategories();
  const whatsapp = useWhatsAppLink();
  const { signOut, busy } = useSignOut(lang);
  const [languageOpen, setLanguageOpen] = useState(false);
  const onPhone = useOnThisPhone();
  const refusedCount = onPhone.data.items.filter((i) => i.status === "rejected").length;

  const name = me.data?.name ?? null;
  const contact = me.data?.email ?? me.data?.phone ?? null;
  const reminders = prefs.data ? remindersOn(prefs.data) : null;
  const own = categories.data ? ownCount(categories.data) : null;
  const version = currentAppVersion();
  const site = webUrl();

  return (
    <SettingsPage title={t.title} lang={lang} testID="settings-screen">
      <Card variant="list">
        {me.isPending ? (
          <View className="min-h-14 flex-row items-center gap-3 py-2 pl-3.5 pr-2.5" testID="settings-profile-loading">
            <Skeleton className="h-10 w-10 rounded-full" />
            <View className="flex-1 gap-2">
              <Skeleton className="h-4 w-2/5" />
              <Skeleton className="h-3 w-3/5" />
            </View>
          </View>
        ) : !me.data ? null /* could not be read (offline): the rows below still work */ : (
          <Pressable
            className="min-h-14 flex-row items-center gap-3 py-2 pl-3.5 pr-2.5 active:bg-pp-sunken"
            accessibilityRole="button"
            accessibilityLabel={[t.rowProfile, name, contact].filter(Boolean).join(", ")}
            onPress={() => router.push("/settings/profile")}
            testID="settings-profile"
          >
            <View className="h-10 w-10 items-center justify-center rounded-full bg-pp-hero">
              <Text variant="label-lg" weight="bold" className="text-pp-on-hero">
                {initials(name, me.data?.email)}
              </Text>
            </View>
            <View className="min-w-0 flex-1">
              <Text variant="body-md" weight="semibold" className="text-pp-ink" numberOfLines={1}>
                {name ?? contact ?? ""}
              </Text>
              {name && contact ? (
                <Text variant="body-sm" className="text-pp-ink-muted" numberOfLines={1}>
                  {contact}
                </Text>
              ) : null}
            </View>
            <ChevronRight size={20} strokeWidth={1.75} color={colour("ink-subtle")} />
          </Pressable>
        )}
        <ListRow divided={!!me.data || me.isPending} icon={Languages} title={t.languageLabel} subtitle={lang === "PCM" ? t.languagePCM : t.languageEN} onPress={() => setLanguageOpen(true)} testID="settings-language" />
        <ListRow divided icon={BellRing} title={t.rowNotifications} subtitle={reminders ? t.rowNotificationsHint(reminders.on, reminders.of) : undefined} onPress={() => router.push("/settings/reminders")} testID="settings-reminders" />
        {/* as on the web: shown only once WhatsApp is set up on the server (a row that leads to "not switched on" helps no one) */}
        {whatsapp.data?.available ? <ListRow divided icon={MessageCircle} title={t.rowWhatsApp} subtitle={t.rowWhatsAppHint(whatsapp.data.linked)} onPress={() => router.push("/settings/whatsapp")} testID="settings-whatsapp" /> : null}
      </Card>

      <SectionTitle text={t.sectionMoney} />
      <Card variant="list">
        <ListRow icon={Wallet} title={t.rowChannels} subtitle={places.data ? t.rowChannelsHint(places.data.length) : undefined} onPress={() => router.push("/settings/channels")} testID="settings-channels" />
        <ListRow divided icon={Shapes} title={t.rowCategories} subtitle={own === null ? undefined : own > 0 ? n.categoriesOwn(own) : t.rowCategoriesHint} onPress={() => router.push("/settings/categories")} testID="settings-categories" />
        {/* BUSINESS SETTINGS SLOT: the Business agent fills components/settings/business-slot.tsx (B2-BusinessSettings) */}
        <BusinessSettingsRow lang={lang} />
      </Card>

      <SectionTitle text={t.sectionApp} />
      <Card variant="list">
        <AppearanceRow lang={lang} />
        <ListRow divided icon={Smartphone} title={t.rowPhone} subtitle={refusedCount > 0 ? homeCopy(lang).needLook(refusedCount) : t.rowPhoneHint} onPress={() => router.push("/settings/phone")} testID="settings-phone" />
        <ListRow divided icon={ShieldCheck} title={t.rowPrivacy} subtitle={t.rowPrivacyHint} onPress={() => router.push("/settings/privacy")} testID="settings-privacy" />
        <WidgetAmountsRow lang={lang} divided />
        {site ? <ListRow divided icon={LifeBuoy} title={n.helpRow} subtitle={n.helpHint} onPress={() => void Linking.openURL(`${site}/faq`)} testID="settings-help" /> : null}
        <View className="min-h-14 flex-row items-center gap-3 border-t border-pp-outline py-2 pl-3.5 pr-2.5" accessible testID="settings-about">
          <View className="h-10 w-10 items-center justify-center rounded-pp-md bg-pp-sunken">
            <Info size={22} strokeWidth={1.75} color={colour("ink-muted")} />
          </View>
          <View className="min-w-0 flex-1">
            <Text variant="body-md" weight="semibold" className="text-pp-ink">
              {t.rowAbout}
            </Text>
            <Text variant="body-sm" className="text-pp-ink-muted">
              {version ? n.aboutVersion(version) : t.aboutBody}
            </Text>
          </View>
        </View>
      </Card>

      <Button
        variant="ghost"
        className="mt-3 h-control border border-pp-outline-strong"
        label={t.signOut}
        busyLabel={n.signingOut}
        busy={busy}
        onPress={() => void signOut()}
        testID="settings-sign-out"
      />

      <LanguageSheet open={languageOpen} onClose={() => setLanguageOpen(false)} lang={lang} />
    </SettingsPage>
  );
}
