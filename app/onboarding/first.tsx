import { useQueryClient } from "@tanstack/react-query";
import { StatusBar } from "expo-status-bar";
import { useEffect, useState } from "react";
import { ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { SystemNavigationBar } from "@/lib/theme/navigation-bar";
import { LightScope } from "@/theme/scope";
import { draftFromCapture, isToday, type FirstDraft } from "@/components/onboarding/first-spend-draft";
import { logFirstSpend, whenSynced } from "@/components/onboarding/first-spend-save";
import { StageTextButton, useOnline } from "@/components/onboarding/parts";
import { finishSetup, preferredAccountId } from "@/components/onboarding/setup-actions";
import { useSetup } from "@/components/onboarding/setup-context";
import { EntryRow } from "@/components/pp/entry-row";
import { Notice } from "@/components/shell/notice";
import { Button } from "@/components/ui/button";
import { Check, ShieldCheck } from "@/components/ui/icons";
import { Text } from "@/components/ui/text";
import { useToast } from "@/components/ui/toast";
import { TextField } from "@/components/ui/text-field";
import { requestSync } from "@/lib/auth/phone";
import { homeCopy } from "@/lib/messages/copy";
import { friendlyError } from "@/lib/messages/messages";
import { removeEntry } from "@/lib/offline-sync/outbox";
import { getDb } from "@/lib/offline-sync/runtime";
import { confirmCapture, readText, useWhatsAppLink } from "@/lib/queries/onboarding";
import { keys } from "@/lib/query/keys";
import { paletteFor } from "@/theme/palette";

/** Drawn the same on light and dark phones (DESIGN.md: the first-run stage), so its colours are always the light ones. */
const STAGE = paletteFor("light");

const MAX_CHARS = 500; // the API's limit for one message
const READ_AFTER_MS = 600; // read the words a moment after typing stops

/**
 * P1-Onboard4: log one real spend straight away (the goal: a first entry within a minute of signing up). Setup is
 * already finished on the server; this screen only offers the first entry. As the person types, the words are read
 * (POST /v1/capture/text) and a card shows how; "Log it" saves into the phone's outbox, so it works with no signal.
 * "Log it" and "I'll do it later" both end setup with `finishSetup`: GET /v1/me is read again and the gate moves to
 * Home, where the Home tour takes over.
 *
 * Not built here (reported): the "Say it" microphone (needs a recording module, the quick-add agent's), and the
 * artboard's "change" chips on the card (they need the category and channel pickers).
 */
export default function FirstSpend() {
  const { colour } = STAGE;
  const queryClient = useQueryClient();
  const toast = useToast();
  const insets = useSafeAreaInsets();
  const online = useOnline();
  const whatsapp = useWhatsAppLink();
  const setup = useSetup();
  const { copy, lang } = setup;

  const [text, setText] = useState("");
  // the read-back and the words it was read from: it only shows while the box still says exactly that
  const [read, setRead] = useState<{ text: string; draft: FirstDraft | null } | null>(null);
  const [readingFor, setReadingFor] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  // Offline there is no read-back; "Log it" still works from the amount alone.
  const typed = text.trim();
  useEffect(() => {
    if (typed.length < 3 || !online) return;
    let current = true;
    const timer = setTimeout(async () => {
      setReadingFor(typed);
      try {
        const next = draftFromCapture(await readText(typed));
        if (current) setRead({ text: typed, draft: next });
      } catch {
        // no read-back this time; "Log it" reads it again, or falls back to the number typed
      } finally {
        if (current) setReadingFor(null);
      }
    }, READ_AFTER_MS);
    return () => {
      current = false;
      clearTimeout(timer);
    };
  }, [typed, online]);
  const draft = read && read.text === typed ? read.draft : null;
  const reading = readingFor === typed && !draft;

  const defaultAccountId = preferredAccountId(setup.picked, setup.accounts);
  const accountName = (id: string | null) => setup.accounts.find((a) => a.id === id)?.name ?? null;

  /** After the entry is safe on the phone: say so (with Undo), ask for a send, end setup, and say when it reached the account. */
  async function announce(entryId: string, captureId: string | null) {
    const home = homeCopy(lang);
    const db = await getDb();
    const undo = async () => {
      await removeEntry(db, entryId);
      void requestSync();
      toast.show({ message: home.entryRemoved });
    };
    toast.show({ message: home.savedOnPhone, action: { label: home.undo, onPress: () => void undo() } });
    // Watch first, then ask: a send on a good signal can finish before setup does. With no signal it stays on the phone and the
    // sync sends it when the signal is back.
    whenSynced(db, entryId, () => {
      toast.show({ message: home.saved, action: { label: home.undo, onPress: () => void undo() } });
      void queryClient.invalidateQueries({ queryKey: keys.derived });
      // Tell the server the read-back was right (only when it came from reading the typed words).
      if (captureId) void confirmCapture(captureId, entryId).catch(() => undefined);
    });
    void requestSync();
    await finishSetup(queryClient, setup.finished);
  }

  async function log() {
    if (saving) return;
    if (!typed) return setProblem(copy.needsAmount);
    setProblem(null);
    setSaving(true);
    try {
      const outcome = await logFirstSpend({ db: await getDb(), typed: text, draft, defaultAccountId });
      if (!outcome.ok) {
        setSaving(false);
        return setProblem(copy.needsAmount);
      }
      await announce(outcome.entryId, outcome.captureId);
    } catch (error) {
      // What they typed stays in the box.
      const message = friendlyError(error, lang);
      setProblem(`${message.title}. ${message.body}`);
      setSaving(false);
    }
  }

  async function later() {
    setLeaving(true);
    await finishSetup(queryClient, setup.finished);
    setLeaving(false); // still here only if the gate could not move yet: let them try again
  }

  const first = setup.name.trim() || null;
  const title = draft ? (draft.categoryName ?? (draft.note || copy.today)) : "";
  const when = draft ? (isToday(draft.occurredAt) ? copy.today : new Date(draft.occurredAt).toLocaleDateString("en-NG", { day: "numeric", month: "short" })) : "";

  return (
    <LightScope className="flex-1 bg-pp-stage" style={{ paddingTop: insets.top }}>
      <StatusBar style="light" />
      <SystemNavigationBar buttons="light" />
      <ScrollView className="flex-1" contentContainerStyle={{ flexGrow: 1 }} keyboardShouldPersistTaps="handled">
        <View className="px-6 pt-6">
          <View className="h-11 flex-row items-center gap-2.5 self-start rounded-full border border-pp-ink-muted bg-pp-hero pl-1 pr-4">
            <View className="h-[34px] w-[34px] items-center justify-center rounded-full bg-pp-income" importantForAccessibility="no-hide-descendants">
              <Check size={18} strokeWidth={3} color={colour("on-brand")} />
            </View>
            <Text variant="label-lg" className="text-pp-on-hero" testID="setup-welcome">
              {copy.welcome(first)}
            </Text>
          </View>
          <Text variant="headline-lg" weight="extrabold" accessibilityRole="header" className="mt-5 text-pp-on-hero">
            {copy.firstTitle}
          </Text>
          <Text variant="body-md" className="mt-2 text-pp-outline-strong">
            {copy.firstHint}
          </Text>
        </View>

        {/* The sheet pulled up over the page (DESIGN.md: 40 px on the top-left corner only). */}
        <View accessibilityLabel={copy.firstLabel} className="mt-6 flex-1 rounded-tl-sheet-lg bg-pp-hero px-5 pt-3" style={{ paddingBottom: insets.bottom + 16 }}>
          <View className="h-1 w-9 self-center rounded-full bg-pp-ink-muted" importantForAccessibility="no" />
          <TextField
            tone="stage"
            className="mt-4"
            label={copy.firstLabel}
            value={text}
            onChangeText={(t) => setText(t.replace(/\s*[\r\n]+\s*/g, " ").slice(0, MAX_CHARS))}
            placeholder={copy.firstPlaceholder}
            autoComplete="off"
            autoCorrect={false}
            returnKeyType="go"
            onSubmitEditing={() => void log()}
            testID="first-spend-input"
          />

          <View className="mt-4 min-h-[96px]" accessibilityLiveRegion="polite">
            {draft ? (
              <>
                <Text variant="overline" className="text-pp-outline-strong">
                  {copy.checkThenLog}
                </Text>
                <View className="mt-2 overflow-hidden rounded-pp-lg" testID="first-spend-card">
                  <EntryRow id="first-spend" title={title} channel={accountName(draft.accountId ?? defaultAccountId)} time={when} amountKobo={draft.amountKobo} type={draft.type} categoryId={draft.categoryId} lang={lang} />
                </View>
              </>
            ) : reading ? (
              <Text variant="body-sm" className="text-pp-outline-strong" accessibilityLabel={copy.firstReading} testID="first-spend-reading">
                …
              </Text>
            ) : !online && typed ? (
              <Text variant="body-sm" className="text-pp-outline-strong" testID="first-spend-offline">
                {copy.firstOffline}
              </Text>
            ) : null}
          </View>

          {problem ? (
            <View className="mt-2">
              <Notice text={problem} testID="setup-problem" />
            </View>
          ) : null}

          <View className="mt-5 gap-1">
            <Button variant="stage-primary" label={copy.logIt} busyLabel={copy.logging} busy={saving} disabled={leaving} onPress={() => void log()} testID="first-spend-log" />
            <StageTextButton label={copy.later} onPress={() => void later()} disabled={saving || leaving} testID="first-spend-later" />
          </View>
          <View className="mt-3 flex-row items-start gap-2.5">
            <ShieldCheck size={16} strokeWidth={1.75} color={colour("outline-strong")} />
            <Text variant="body-sm" className="flex-1 text-pp-outline-strong">
              {copy.trust}
            </Text>
          </View>
          {whatsapp.data?.available && !whatsapp.data.linked ? (
            <Text variant="body-sm" className="mt-2 text-center text-pp-outline-strong" testID="first-spend-whatsapp">
              {copy.whatsappNext}
            </Text>
          ) : null}
        </View>
      </ScrollView>
    </LightScope>
  );
}
