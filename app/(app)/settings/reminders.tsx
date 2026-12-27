import { useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Linking, View } from "react-native";

import { Clock3 } from "@/components/settings/icons";
import { PageLoading, ReadProblem, SectionTitle, SettingsPage, SwitchRow, useProblemToast, useSettingsLang } from "@/components/settings/parts";
import { clockLabel, DEFAULT_QUIET, DEFAULT_REMINDER, hasChannel, REMINDER_EARLIEST, pushTestLine, REMINDER_LATEST, sharedQuiet, splitPrefs, validQuiet, withChannel, type PushTestLine } from "@/components/settings/settings-logic";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { TimeField } from "@/components/ui/date-field";
import { Text } from "@/components/ui/text";
import { useToast } from "@/components/ui/toast";
import { useSession } from "@/lib/auth/session";
import { settingsCopy } from "@/lib/messages/settings-copy";
import { pushCopy } from "@/lib/messages-native/push-copy";
import { settingsNativeCopy } from "@/lib/messages-native/settings-copy";
import { usePhonePush } from "@/lib/push/use-phone-push";
import { keys } from "@/lib/query/keys";
import { useMe } from "@/lib/queries/me";
import { sendTestNotification, updateNotificationPref, useNotificationPrefs, useWhatsAppLink, type NotificationType, type Pref, type PrefChanges } from "@/lib/queries/settings";

/**
 * Reminders and alerts (P5-Reminders), the server-side preferences exactly as the web's notifications screen: each kind
 * on or off, where it goes (email, WhatsApp when linked), the daily reminder's time, and one quiet-hours window for all.
 * What was tapped shows at once and the server's answer replaces it; a problem puts it back and says so. Channels this
 * screen does not show are always left as they were.
 *
 * Push (M9): "Reminders on this phone" at the top is this phone's own switch (lib/push): the only place the app asks
 * Android for permission, from a tap; after a no that Android won't ask again, it says how to allow it and opens the
 * phone's settings. Each kind then gets "On this phone" (the PUSH channel, the same one the web's push uses), usable
 * only while this phone's switch is on.
 *
 * "Send me a test notification" shows under that switch only while it is on (the test goes to phones with notifications
 * allowed, so with the switch off there is nothing to try). It never asks Android for permission; the one calm line
 * after it is about this phone only (the API's `app` result), never the email.
 *
 * Times are picked in Android's own time dialog, any minute (as on the web's time box), so a time saved on the web (19:30)
 * shows and is kept exactly. The daily reminder is only ever 8am to 9pm; a time outside says so and is not saved.
 */
export default function Reminders() {
  const lang = useSettingsLang();
  const t = settingsCopy(lang);
  const n = settingsNativeCopy(lang);
  const prefs = useNotificationPrefs();
  const me = useMe();
  const whatsapp = useWhatsAppLink();
  const queryClient = useQueryClient();
  const toast = useToast();
  const failed = useProblemToast(lang);
  const session = useSession();
  const pw = pushCopy(lang);
  const phone = usePhonePush(session.status === "signed-in" ? session.userId : null, lang);
  const phoneOn = phone.row === "on";
  const [testing, setTesting] = useState(false);
  const [testLine, setTestLine] = useState<PushTestLine | null>(null);

  const [shown, setShown] = useState<Partial<Record<NotificationType, Partial<Pref>>>>({});
  const [saving, setSaving] = useState<Partial<Record<NotificationType, boolean>>>({});
  // Quiet hours show what the server holds, or what was just chosen while it saves (then the server's answer again).
  const [quietDraft, setQuietDraft] = useState<{ on: boolean; hours: { start: string; end: string } } | null>(null);
  const [quietBusy, setQuietBusy] = useState(false);
  const serverQuiet = prefs.data ? sharedQuiet(prefs.data) : null;
  const quietOn = quietDraft ? quietDraft.on : !!serverQuiet;
  const quiet = quietDraft?.hours ?? serverQuiet ?? DEFAULT_QUIET;

  const saved = (message: string) => toast.show({ message, aboveNav: false });
  const refresh = () => queryClient.invalidateQueries({ queryKey: keys.notificationPrefs });

  async function change(type: NotificationType, changes: PrefChanges, optimistic: Partial<Pref>, message?: string) {
    setShown((s) => ({ ...s, [type]: { ...s[type], ...optimistic } }));
    setSaving((s) => ({ ...s, [type]: true }));
    try {
      await updateNotificationPref(type, changes);
      await refresh();
      if (message) saved(message);
    } catch (error) {
      failed(error);
    } finally {
      setShown((s) => {
        const { [type]: _gone, ...rest } = s;
        return rest;
      });
      setSaving((s) => ({ ...s, [type]: false }));
    }
  }

  async function saveQuiet(on: boolean, hours: { start: string; end: string }) {
    if (on && !validQuiet(hours)) return saved(t.quietBad);
    setQuietDraft({ on, hours });
    setQuietBusy(true);
    try {
      await Promise.all((prefs.data ?? []).map((p) => updateNotificationPref(p.type, { quietHours: on ? hours : null })));
      await refresh();
      saved(on ? t.quietSaved : t.settingSaved);
    } catch (error) {
      failed(error); // the switch and times go back to what the server holds
    } finally {
      setQuietDraft(null);
      setQuietBusy(false);
    }
  }

  async function phoneSwitch(on: boolean) {
    setTestLine(null); // an old test's line no longer says anything true
    if (!on) {
      await phone.disable();
      return saved(pw.offToast);
    }
    const outcome = await phone.enable();
    if (outcome === "on") saved(pw.onToast);
    else if (outcome === "later") saved(pw.laterToast);
    else if (outcome === "problem") failed(null);
    // "blocked" and "not-ready": the row itself says what to do
  }

  async function sendTest() {
    if (testing) return;
    setTesting(true);
    setTestLine(null);
    try {
      setTestLine(pushTestLine({ result: await sendTestNotification() }));
    } catch (problem) {
      setTestLine(pushTestLine({ problem }));
    } finally {
      setTesting(false);
    }
  }

  const phoneHint = { loading: undefined, "not-ready": pw.rowNotReady, on: pw.rowOn, off: pw.rowOff, blocked: pw.rowBlocked }[phone.row];

  function pickQuiet(which: "start" | "end", time: string) {
    const next = { ...quiet, [which]: time };
    if (!validQuiet(next)) return saved(t.quietBad);
    void saveQuiet(true, next);
  }

  const body = () => {
    if (prefs.isPending) return <PageLoading lang={lang} />;
    if (prefs.isError) return <ReadProblem error={prefs.error} lang={lang} onRetry={() => void prefs.refetch()} retrying={prefs.isFetching} />;

    const hasEmail = !!me.data?.email;
    const list = prefs.data.map((base) => ({ ...base, ...shown[base.type] }));
    const { daily, more } = splitPrefs(list);

    const channelRows = (p: Pref) => {
      if (!p.enabled) return null;
      return (
        <>
          {phone.row !== "not-ready" ? (
            <SwitchRow
              divided
              title={t.pushPerKind}
              note={phoneOn ? undefined : pw.turnOnFirst}
              value={phoneOn && hasChannel(p.channels, "PUSH")}
              disabled={!phoneOn || saving[p.type]}
              onValueChange={(on) => {
                const channels = withChannel(p.channels, "PUSH", on);
                void change(p.type, { channels }, { channels });
              }}
              testID={`pref-${p.type}-push`}
            />
          ) : null}
          <SwitchRow
            divided
            title={t.notifEmail}
            note={hasEmail ? undefined : t.notifEmailNeeded}
            value={hasChannel(p.channels, "EMAIL")}
            disabled={!hasEmail || saving[p.type]}
            onValueChange={(on) => {
              const channels = withChannel(p.channels, "EMAIL", on);
              void change(p.type, { channels }, { channels });
            }}
            testID={`pref-${p.type}-email`}
          />
          {whatsapp.data?.available ? (
            <SwitchRow
              divided
              title={t.notifWhatsApp}
              note={whatsapp.data.linked ? t.notifWhatsAppHint : t.notifWhatsAppNeeded}
              value={whatsapp.data.linked && hasChannel(p.channels, "WHATSAPP")}
              disabled={!whatsapp.data.linked || saving[p.type]}
              onValueChange={(on) => {
                const channels = withChannel(p.channels, "WHATSAPP", on);
                void change(p.type, { channels }, { channels });
              }}
              testID={`pref-${p.type}-whatsapp`}
            />
          ) : null}
        </>
      );
    };

    const kindRow = (p: Pref, divided: boolean) => (
      <SwitchRow
        divided={divided}
        title={t.notifTypes[p.type].name}
        hint={t.notifTypes[p.type].hint}
        value={p.enabled}
        disabled={saving[p.type]}
        onValueChange={(on) => void change(p.type, { enabled: on }, { enabled: on })}
        testID={`pref-${p.type}`}
      />
    );

    return (
      <>
        <Text variant="body-md" className="mb-3 text-pp-ink-muted">
          {t.notifIntro}
        </Text>

        <Card variant="list" className="mb-3">
          <SwitchRow
            title={pw.rowTitle}
            hint={phoneHint}
            note={phone.busy ? pw.turningOn : undefined}
            value={phoneOn}
            disabled={phone.busy || phone.row === "loading" || phone.row === "not-ready" || phone.row === "blocked"}
            onValueChange={(on) => void phoneSwitch(on)}
            testID="phone-push"
          />
          {phone.row === "blocked" ? (
            <View className="px-3.5 pb-3">
              <Button variant="secondary" label={pw.openSettings} onPress={() => void Linking.openSettings()} testID="phone-push-settings" />
            </View>
          ) : null}
          {phoneOn ? (
            <View className="gap-2 px-3.5 pb-3">
              <Button variant="secondary" label={pw.testButton} busyLabel={pw.testSending} busy={testing} onPress={() => void sendTest()} testID="push-test" />
              {testLine ? (
                <Text variant="body-sm" className="text-pp-ink-muted" accessibilityLiveRegion="polite" testID="push-test-result">
                  {pw[testLine]}
                </Text>
              ) : null}
            </View>
          ) : null}
        </Card>

        {daily ? (
          <Card variant="list">
            {kindRow(daily, false)}
            {daily.enabled ? (
              <TimeField
                icon={Clock3}
                label={t.remindAtTitle}
                value={daily.reminderTime ?? DEFAULT_REMINDER}
                valueLabel={clockLabel(daily.reminderTime ?? DEFAULT_REMINDER)}
                min={REMINDER_EARLIEST}
                max={REMINDER_LATEST}
                onChange={(time) => void change("DAILY_REMINDER", { reminderTime: time }, { reminderTime: time }, t.remindAtSaved)}
                onOutOfRange={() => saved(t.remindAtBad)}
                clear={daily.reminderTime ? { label: t.remindAtUsual, onPress: () => void change("DAILY_REMINDER", { reminderTime: null }, { reminderTime: null }, t.settingSaved) } : undefined}
                disabled={saving[daily.type]}
                divided
                testID="reminder-time"
              />
            ) : null}
            {channelRows(daily)}
          </Card>
        ) : null}

        {more.length ? (
          <>
            <SectionTitle text={n.moreReminders} />
            <Card variant="list">
              {more.map((p, i) => (
                <View key={p.type}>
                  {kindRow(p, i > 0)}
                  {channelRows(p)}
                </View>
              ))}
            </Card>
          </>
        ) : null}

        <SectionTitle text={t.quietTitle} />
        <Card variant="list">
          <SwitchRow
            title={t.quietSwitch}
            hint={t.quietHint}
            value={quietOn}
            disabled={quietBusy}
            onValueChange={(on) => void saveQuiet(on, quiet)}
            testID="quiet"
          />
          {quietOn ? (
            <>
              <TimeField label={t.quietFrom} value={quiet.start} valueLabel={clockLabel(quiet.start)} onChange={(time) => pickQuiet("start", time)} disabled={quietBusy} divided testID="quiet-from" />
              <TimeField label={t.quietUntil} value={quiet.end} valueLabel={clockLabel(quiet.end)} onChange={(time) => pickQuiet("end", time)} disabled={quietBusy} divided testID="quiet-until" />
            </>
          ) : null}
        </Card>
      </>
    );
  };

  return (
    <SettingsPage title={t.notifTitle} lang={lang} testID="reminders-screen">
      {body()}
    </SettingsPage>
  );
}
