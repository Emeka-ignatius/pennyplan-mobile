import { useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Linking, View } from "react-native";

import { Clock3 } from "@/components/settings/icons";
import { PageLoading, ReadProblem, SectionTitle, SettingsPage, SwitchRow, TimeRow, useProblemToast, useSettingsLang } from "@/components/settings/parts";
import { clockLabel, DEFAULT_QUIET, DEFAULT_REMINDER, hasChannel, QUIET_TIMES, REMINDER_TIMES, sharedQuiet, splitPrefs, validQuiet, withChannel, withCurrent } from "@/components/settings/settings-logic";
import { TimeSheet } from "@/components/settings/time-sheet";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Text } from "@/components/ui/text";
import { useToast } from "@/components/ui/toast";
import { useSession } from "@/lib/auth/session";
import { settingsCopy } from "@/lib/messages/settings-copy";
import { pushCopy } from "@/lib/messages-native/push-copy";
import { settingsNativeCopy } from "@/lib/messages-native/settings-copy";
import { usePhonePush } from "@/lib/push/use-phone-push";
import { keys } from "@/lib/query/keys";
import { useMe } from "@/lib/queries/me";
import { updateNotificationPref, useNotificationPrefs, useWhatsAppLink, type NotificationType, type Pref, type PrefChanges } from "@/lib/queries/settings";

type Picking = { kind: "reminder" } | { kind: "quiet-from" } | { kind: "quiet-until" } | null;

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

  const [shown, setShown] = useState<Partial<Record<NotificationType, Partial<Pref>>>>({});
  const [saving, setSaving] = useState<Partial<Record<NotificationType, boolean>>>({});
  // Quiet hours show what the server holds, or what was just chosen while it saves (then the server's answer again).
  const [quietDraft, setQuietDraft] = useState<{ on: boolean; hours: { start: string; end: string } } | null>(null);
  const [quietBusy, setQuietBusy] = useState(false);
  const [picking, setPicking] = useState<Picking>(null);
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

  const phoneHint = { loading: undefined, "not-ready": pw.rowNotReady, on: pw.rowOn, off: pw.rowOff, blocked: pw.rowBlocked }[phone.row];

  function pickQuiet(which: "start" | "end", time: string) {
    setPicking(null);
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
        </Card>

        {daily ? (
          <Card variant="list">
            {kindRow(daily, false)}
            {daily.enabled ? <TimeRow icon={Clock3} label={t.remindAtTitle} time={clockLabel(daily.reminderTime ?? DEFAULT_REMINDER)} disabled={saving[daily.type]} onPress={() => setPicking({ kind: "reminder" })} testID="reminder-time" /> : null}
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
              <TimeRow label={t.quietFrom} time={clockLabel(quiet.start)} disabled={quietBusy} onPress={() => setPicking({ kind: "quiet-from" })} testID="quiet-from" />
              <TimeRow label={t.quietUntil} time={clockLabel(quiet.end)} disabled={quietBusy} onPress={() => setPicking({ kind: "quiet-until" })} testID="quiet-until" />
            </>
          ) : null}
        </Card>

        <TimeSheet
          open={picking?.kind === "reminder"}
          onClose={() => setPicking(null)}
          title={t.remindAtTitle}
          hint={t.remindAtHint}
          times={withCurrent(REMINDER_TIMES, daily?.reminderTime ?? null)}
          current={daily?.reminderTime ?? DEFAULT_REMINDER}
          onPick={(time) => {
            setPicking(null);
            void change("DAILY_REMINDER", { reminderTime: time }, { reminderTime: time }, t.remindAtSaved);
          }}
          extra={
            daily?.reminderTime
              ? {
                  label: t.remindAtUsual,
                  onPress: () => {
                    setPicking(null);
                    void change("DAILY_REMINDER", { reminderTime: null }, { reminderTime: null }, t.settingSaved);
                  },
                }
              : undefined
          }
          lang={lang}
        />
        <TimeSheet
          open={picking?.kind === "quiet-from" || picking?.kind === "quiet-until"}
          onClose={() => setPicking(null)}
          title={picking?.kind === "quiet-until" ? t.quietUntil : t.quietFrom}
          hint={n.pickTime}
          times={withCurrent(QUIET_TIMES, picking?.kind === "quiet-until" ? quiet.end : quiet.start)}
          current={picking?.kind === "quiet-until" ? quiet.end : quiet.start}
          onPick={(time) => pickQuiet(picking?.kind === "quiet-until" ? "end" : "start", time)}
          lang={lang}
        />
      </>
    );
  };

  return (
    <SettingsPage title={t.notifTitle} lang={lang} testID="reminders-screen">
      {body()}
    </SettingsPage>
  );
}
