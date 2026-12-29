import { useQueryClient } from "@tanstack/react-query";
import { router, useLocalSearchParams } from "expo-router";
import { useEffect, useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";

import { checkBusinessDetails, currentUse, dayBoxText, dayWords, detailsProblemText, NAME_MAX, planUseForChange, readDay, type BusinessNow, type DetailsProblem, type UseFor } from "@/components/business/business-logic";
import { SellsChips } from "@/components/business/sells-chips";
import { PageLoading, ReadProblem, SettingsPage, useProblemToast, useSettingsLang } from "@/components/settings/parts";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Text } from "@/components/ui/text";
import { TextField } from "@/components/ui/text-field";
import { useToast } from "@/components/ui/toast";
import { settingsCopy } from "@/lib/lang/words";
import { businessNativeCopy, businessWords } from "@/lib/messages-native/business-copy";
import { businessScreenCopy } from "@/lib/messages-native/business-screens-copy";
import { ChevronRight } from "@/components/ui/icons";
import { usePalette } from "@/theme/palette";
import { onboardingText } from "@/lib/messages-native/onboarding-copy";
import { dayKey } from "@/components/add/add-logic";
import { keys } from "@/lib/query/keys";
import type { BusinessSells } from "@/lib/business/business-sells";
import { businessOnboardingCopy } from "@/lib/messages-native/business-onboarding-copy";
import { createBusiness, sellsOf, updateBusiness, useBusinessState } from "@/lib/queries/business";
import { useMe } from "@/lib/queries/me";
import { saveMe } from "@/lib/queries/onboarding";

const USES = ["PERSONAL", "BUSINESS", "BOTH"] as const satisfies readonly UseFor[];
type Field = "name" | "startedOn" | "cash";

/**
 * "I run a business" (B2-BusinessSettings), as the web's BusinessScreen: turn Business mode on (a name, what it sells, the day you
 * started, and optionally the cash the business has now), change those, and turn it off and on again. Turning it off hides the business screens
 * and keeps every entry. Under it, "What I use PennyPlan for" (the web keeps that card on the profile page; the phone's profile page
 * belongs to Settings, so it sits here). Anyone on a server without Business mode is sent back to Settings.
 *
 * What was typed is never overwritten after the boxes are first filled, and stays when a save does not go through.
 *
 * What it sells (owner decision 29 Dec 2026) is required to turn it on and can be changed, never cleared; a business made before the
 * question shows it unpicked, and saving the other details does not need it (only turning on does).
 */
export function BusinessSettings() {
  const lang = useSettingsLang();
  const { colour } = usePalette();
  const s = businessScreenCopy(lang);
  const b = businessWords(lang);
  const w = businessNativeCopy(lang);
  const words = businessOnboardingCopy(lang);
  const t = settingsCopy(lang);
  const uses = onboardingText(lang).uses;
  const queryClient = useQueryClient();
  const toast = useToast();
  const failed = useProblemToast(lang);
  const { use } = useLocalSearchParams<{ use?: string }>();
  const state = useBusinessState();
  const me = useMe();
  const business = state.data?.business ?? null;

  const [name, setName] = useState("");
  const [dayText, setDayText] = useState("");
  const [cashText, setCashText] = useState("");
  const [sells, setSells] = useState<BusinessSells | null>(null);
  const [sellsMissing, setSellsMissing] = useState(false);
  const [problems, setProblems] = useState<Partial<Record<Field, DetailsProblem | "day-unreadable">>>({});
  const [busy, setBusy] = useState<null | "details" | "pause" | "use">(null);
  // "My business" or "Both" picked before a business exists: saved together with the business when it is turned on.
  const [wantUse, setWantUse] = useState<"BUSINESS" | "BOTH" | null>(use === "BUSINESS" || use === "BOTH" ? use : null);
  const [asking, setAsking] = useState<{ kind: "off" } | { kind: "resume"; useFor: "BUSINESS" | "BOTH" } | null>(null);

  // Fill the boxes from the saved business once; after that the person's typing is never overwritten.
  const [filled, setFilled] = useState(false);
  if (state.data && !filled) {
    setFilled(true);
    setName(business?.name ?? "");
    setDayText(dayBoxText(business?.startedOn ?? dayKey(new Date())));
    setCashText(business?.openingCashKobo != null ? String(business.openingCashKobo / 100) : "");
    setSells(sellsOf(business));
  }

  // A server without Business mode has nothing to show here.
  useEffect(() => {
    if (state.data && !state.data.available) router.replace("/settings");
  }, [state.data]);

  const say = (message: string) => toast.show({ message, aboveNav: false });

  if (state.isError && !state.data) {
    return (
      <SettingsPage title={s.settingsTitle} lang={lang} testID="business-settings">
        <ReadProblem error={state.error} lang={lang} onRetry={() => void state.refetch()} retrying={state.isFetching} />
      </SettingsPage>
    );
  }
  if (!state.data || !state.data.available) {
    return (
      <SettingsPage title={s.settingsTitle} lang={lang} testID="business-settings">
        <PageLoading lang={lang} />
      </SettingsPage>
    );
  }

  const paused = business?.paused ?? false;
  const now: BusinessNow = !business ? "none" : paused ? "paused" : "on";
  const day = readDay(dayText);

  async function submit() {
    if (busy) return;
    const checked = checkBusinessDetails({ name, startedOn: day ?? "", cashText });
    const noSells = !business && !sells; // turning on needs it; Other is the way out
    setSellsMissing(noSells);
    if (!checked.ok || (!day && dayText.trim())) {
      const next: typeof problems = checked.ok ? {} : { ...checked.problems };
      if (!day && dayText.trim()) next.startedOn = "day-unreadable";
      return setProblems(next);
    }
    setProblems({});
    if (noSells) return;
    setBusy("details");
    try {
      if (business) {
        await updateBusiness(queryClient, { ...checked.value, ...(sells && { sells }) });
        say(b.saved);
      } else {
        if (!sells) return;
        await createBusiness(queryClient, { name: checked.value.name, startedOn: checked.value.startedOn, sells, ...(checked.value.openingCashKobo !== null && { openingCashKobo: checked.value.openingCashKobo }) });
        say(b.turnedOn);
        // They picked "My business" or "Both" below (or came with ?use=): the answer is saved now the business exists.
        if (wantUse) {
          queryClient.setQueryData(keys.me, await saveMe({ useFor: wantUse }));
          setWantUse(null);
        }
      }
    } catch (error) {
      failed(error);
    } finally {
      setBusy(null);
    }
  }

  async function setPaused(next: boolean) {
    if (busy) return;
    setBusy("pause");
    try {
      await updateBusiness(queryClient, { paused: next });
      say(next ? b.turnedOffNote : b.turnedOnAgain);
    } catch (error) {
      failed(error);
    } finally {
      setBusy(null);
    }
  }

  async function run(work: () => Promise<unknown>) {
    setBusy("use");
    try {
      await work();
      setAsking(null);
      say(t.settingSaved);
    } catch (error) {
      failed(error);
    } finally {
      setBusy(null);
    }
  }
  const saveUse = (useFor: UseFor) => run(async () => queryClient.setQueryData(keys.me, await saveMe({ useFor })));
  const pauseThenSave = (next: boolean, useFor: UseFor) =>
    run(async () => {
      await updateBusiness(queryClient, { paused: next });
      queryClient.setQueryData(keys.me, await saveMe({ useFor }));
    });

  const current = wantUse ?? currentUse(me.data?.useFor, now);
  function choose(value: UseFor) {
    if (busy) return;
    if (value === current) return setAsking(null);
    const plan = planUseForChange(value, now);
    setWantUse(plan.kind === "create" ? plan.useFor : null); // the boxes above turn it on; the answer is saved with it
    if (plan.kind === "create") return setAsking(null);
    if (plan.kind === "save") return void saveUse(plan.useFor);
    setAsking(plan.kind === "ask-off" ? { kind: "off" } : { kind: "resume", useFor: plan.useFor });
  }

  const problemOf = (field: Field): string | null => {
    const p = problems[field];
    if (!p) return null;
    return p === "day-unreadable" ? w.dayUnreadable : detailsProblemText(b, p);
  };

  return (
    <SettingsPage title={s.settingsTitle} lang={lang} testID="business-settings">
      <Text variant="body-md" className="mb-4 text-pp-ink-muted">
        {b.intro}
      </Text>

      {paused ? (
        <Card className="gap-4" testID="business-paused-card">
          <Text variant="body-md">{b.turnedOffNote}</Text>
          <Button label={b.turnOnAgain} busyLabel={b.turningOnAgain} busy={busy === "pause"} disabled={!!busy} onPress={() => void setPaused(false)} testID="business-turn-on-again" />
        </Card>
      ) : (
        <Card className="gap-4">
          <TextField label={b.nameLabel} value={name} onChangeText={setName} placeholder={b.namePlaceholder} maxLength={NAME_MAX + 20} autoComplete="organization" problem={problemOf("name")} testID="business-name" />
          <View testID="business-sells">
            <Text variant="label-md" className="mb-2">
              {words.sellsLabel}
            </Text>
            <SellsChips
              value={sells}
              onChange={(next) => {
                setSells(next);
                setSellsMissing(false);
              }}
              lang={lang}
            />
            {sellsMissing ? (
              <Text variant="body-sm" className="mt-1.5 text-pp-error" accessibilityLiveRegion="polite" testID="business-sells-problem">
                {words.sellsNeeded}
              </Text>
            ) : null}
          </View>
          <TextField
            label={b.startedLabel}
            value={dayText}
            onChangeText={setDayText}
            placeholder="6/11/2026"
            keyboardType="numbers-and-punctuation"
            helper={day ? `${w.dayReadAs(dayWords(day))} ${b.startedHint}` : w.dayLabelHint}
            problem={problemOf("startedOn")}
            testID="business-started"
          />
          <TextField label={b.cashLabel} value={cashText} onChangeText={setCashText} placeholder={b.cashPlaceholder} keyboardType="decimal-pad" helper={b.cashHint} problem={problemOf("cash")} testID="business-cash" />
          <Button
            label={business ? b.save : b.turnOn}
            busyLabel={business ? b.saving : b.turningOn}
            busy={busy === "details"}
            disabled={!!busy && busy !== "details"}
            onPress={() => void submit()}
            testID="business-submit"
          />
        </Card>
      )}

      <Text variant="body-sm" className="mt-3 text-pp-ink-muted">
        {b.personalUnchanged}
      </Text>


      {me.data ? (
        <Card className="mt-6 gap-3" testID="business-use-for">
          <Text variant="label-md" accessibilityRole="header">
            {b.useLabel}
          </Text>
          <View className="flex-row gap-2" accessibilityRole="radiogroup" accessibilityLabel={b.useLabel}>
            {USES.map((value) => {
              const on = current === value;
              return (
                <Pressable
                  key={value}
                  accessibilityRole="radio"
                  accessibilityLabel={`${uses[value].label}. ${uses[value].hint}`}
                  accessibilityState={{ checked: on, disabled: !!busy }}
                  disabled={!!busy}
                  onPress={() => choose(value)}
                  style={USE_TILE}
                  className={`flex-1 rounded-pp-md border ${on ? "border-pp-selected-border bg-pp-navy" : "border-pp-outline bg-pp-surface active:bg-pp-sunken"}`}
                  testID={`business-use-${value}`}
                >
                  <Text variant="label-lg" className={on ? "text-pp-on-navy" : "text-pp-ink"}>
                    {uses[value].label}
                  </Text>
                  <Text variant="body-sm" className={`mt-0.5 ${on ? "text-pp-on-navy" : "text-pp-ink-muted"}`}>
                    {uses[value].hint}
                  </Text>
                </Pressable>
              );
            })}
          </View>
          {current === "BUSINESS" && !asking ? (
            <Button variant="ghost" label={s.trackOwnToo} disabled={!!busy} onPress={() => choose("BOTH")} testID="business-track-own" />
          ) : null}
          {current !== "BUSINESS" && business && !asking ? (
            <Text variant="body-sm" className="text-pp-ink-muted" accessibilityLiveRegion="polite" testID="business-use-note">
              {current === "BOTH" ? s.useNoteBoth : s.useNotePersonal}
            </Text>
          ) : null}
          {asking ? (
            <View className="gap-2 rounded-pp-md bg-pp-sunken p-3" accessibilityLiveRegion="polite" testID="business-use-ask">
              <Text variant="title-md">{asking.kind === "off" ? b.useOffTitle : b.useResumeTitle}</Text>
              <Text variant="body-sm" className="text-pp-ink-muted">
                {b.useOffBody}
              </Text>
              {asking.kind === "off" ? (
                <>
                  <Button label={b.useOffYes} disabled={!!busy} busy={busy === "use"} onPress={() => void pauseThenSave(true, "PERSONAL")} testID="business-use-off-yes" />
                  <Button variant="secondary" label={b.useOffKeep} disabled={!!busy} onPress={() => void saveUse("BOTH")} testID="business-use-off-keep" />
                </>
              ) : (
                <>
                  <Button label={b.useResumeYes} disabled={!!busy} busy={busy === "use"} onPress={() => void pauseThenSave(false, asking.useFor)} testID="business-use-resume-yes" />
                  <Button variant="secondary" label={b.useCancel} disabled={!!busy} onPress={() => setAsking(null)} testID="business-use-cancel" />
                </>
              )}
            </View>
          ) : null}
        </Card>
      ) : null}

      {business && !paused ? (
        <Card variant="list" className="mt-6">
          <Pressable onPress={() => void setPaused(true)} disabled={!!busy} accessibilityRole="button" accessibilityLabel={`${b.turnOff}. ${s.turnOffHint}`} accessibilityState={{ busy: busy === "pause", disabled: !!busy }} className="min-h-row flex-row items-center gap-3 px-4 py-3 active:bg-pp-sunken" testID="business-turn-off">
            <View className="min-w-0 flex-1">
              <Text variant="label-lg">{busy === "pause" ? b.turningOff : b.turnOff}</Text>
              <Text variant="body-sm" className="mt-0.5 text-pp-ink-muted">
                {s.turnOffHint}
              </Text>
            </View>
            <ChevronRight size={20} strokeWidth={1.75} color={colour("ink-subtle")} />
          </Pressable>
        </Card>
      ) : null}
    </SettingsPage>
  );
}

/** The use tiles' size and inner spacing in style: the class versions didn't apply on the phone and the words sat on the border (29 Dec 2026). */
const USE_TILE = StyleSheet.create({ t: { minHeight: 84, paddingHorizontal: 12, paddingVertical: 10 } }).t;
