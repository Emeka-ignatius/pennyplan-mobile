import { useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { View } from "react-native";

import { Clock3 } from "@/components/settings/icons";
import { PageLoading, ReadProblem, SectionTitle, SettingsPage, SwitchRow, TimeRow, useProblemToast, useSettingsLang } from "@/components/settings/parts";
import { clockLabel, DEFAULT_QUIET, DEFAULT_REMINDER, hasChannel, QUIET_TIMES, REMINDER_TIMES, sharedQuiet, splitPrefs, validQuiet, withChannel, withCurrent } from "@/components/settings/settings-logic";
import { TimeSheet } from "@/components/settings/time-sheet";
import { Card } from "@/components/ui/card";
import { Text } from "@/components/ui/text";
import { useToast } from "@/components/ui/toast";
import { settingsCopy } from "@/lib/messages/settings-copy";
import { settingsNativeCopy } from "@/lib/messages-native/settings-copy";
import { keys } from "@/lib/query/keys";
import { useMe } from "@/lib/queries/me";
import { updateNotificationPref, useNotificationPrefs, useWhatsAppLink, type NotificationType, type Pref, type PrefChanges } from "@/lib/queries/settings";

type Picking = { kind: "reminder" } | { kind: "quiet-from" } | { kind: "quiet-until" } | null;

/**
 * Reminders and alerts (P5-Reminders), the server-side preferences exactly as the web's notifications screen: each kind
 * on or off, where it goes (email, WhatsApp when linked), the daily reminder's time, and one quiet-hours window for all.
 * What was tapped shows at once and the server's answer replaces it; a problem puts it back and says so. Channels this
 * screen does not show (push, which M9 registers) are always left as they were. Registering the phone for push is M9.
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
