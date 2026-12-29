import { useQueryClient } from "@tanstack/react-query";
import { router } from "expo-router";
import { useRef, useState } from "react";
import { Pressable, View } from "react-native";

import { capitalEntry, checkBusinessDetails, dayBoxText, dayWords, detailsProblemText, finishBusinessSetup, NAME_MAX, readDay } from "@/components/business/business-logic";
import { SellsChips } from "@/components/business/sells-chips";
import { BackButton, SetupTitle, StageSkeleton, StageTextButton, useOnline } from "@/components/onboarding/parts";
import { markOnboarded, setupProblem } from "@/components/onboarding/setup-actions";
import { useSetup } from "@/components/onboarding/setup-context";
import { ONBOARDING_ROUTES, stepOf } from "@/components/onboarding/setup-path";
import { StageScreen } from "@/components/pp/stage-screen";
import { Notice } from "@/components/shell/notice";
import { dayKey } from "@/components/add/add-logic";
import { Button } from "@/components/ui/button";
import { ShieldCheck } from "@/components/ui/icons";
import { Text } from "@/components/ui/text";
import { TextField } from "@/components/ui/text-field";
import { businessNativeCopy, businessWords } from "@/lib/messages-native/business-copy";
import { businessOnboardingCopy, type BusinessOnboardingCopy } from "@/lib/messages-native/business-onboarding-copy";
import type { BusinessSells } from "@/lib/business/business-sells";
import type { Lang } from "@/lib/lang";
import { uiCopy } from "@/lib/messages-native/ui-copy";
import { formatNaira, parseNairaInput } from "@/lib/money";
import { createBusiness, saveBusinessEntry, sellsOf, updateBusiness } from "@/lib/queries/business";
import { useMe } from "@/lib/queries/me";
import { useBusinessState } from "@/lib/queries/onboarding";
import { paletteFor } from "@/theme/palette";

/** Drawn the same on light and dark phones (DESIGN.md: the first-run stage), so its colours are always the light ones. */
const STAGE = paletteFor("light");

/** Quick picks for the money put in, in naira (the web's). */
const CHIPS = [50_000, 100_000, 250_000, 500_000];

/**
 * "Your business" (B2-SetupBusiness), screen 2 of 4 on the My business and Both paths: a name, what it sells (REQUIRED, owner
 * decision 29 Dec 2026, though the artboard says optional: Continue waits until one is picked, Other is the way out), the day it
 * started, and optionally the money put in ("Skip, add it later" empties it). It needs a connection, because the business has to exist on the server before anything
 * can be logged to it; offline, every box keeps what was typed. The money put in is a Capital entry through the outbox, queued only
 * after the server has the business (finishBusinessSetup keeps that order).
 *
 * My business: the business finishes setup (`markOnboarded`, kept in `useSetup().finished`, never in keys.me), then where sales and
 * costs go (B3-Channels). Both: then how money comes in and where it lives (B3-BothStep3).
 *
 * Coming back with the business already made (made on another phone, or before a stop): only the money is asked, and what it sells
 * too if the business never said (saved with PATCH /v1/business).
 */
export default function BusinessSetup() {
  const { colour } = STAGE;
  const queryClient = useQueryClient();
  const setup = useSetup();
  const { copy, lang } = setup;
  const me = useMe();
  const state = useBusinessState();
  const online = useOnline();
  const b = businessWords(lang);
  const w = businessNativeCopy(lang);
  const words = businessOnboardingCopy(lang);
  const path = setup.answer ?? me.data?.useFor ?? "BUSINESS";
  const { step, total } = stepOf("business", path);
  const business = state.data?.business ?? null;
  const savedSells = sellsOf(business);
  const sells = setup.sells ?? savedSells;
  // asked while the business is being made, or when the one already made never said
  const askSells = !business || !savedSells;

  const [name, setName] = useState("");
  const [dayText, setDayText] = useState(() => dayBoxText(dayKey(new Date())));
  const [moneyText, setMoneyText] = useState("");
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const capitalSaved = useRef(false); // a second press must not add the money twice
  const day = readDay(dayText);

  const onDone = () => router.push(path === "BOTH" ? ONBOARDING_ROUTES.money : ONBOARDING_ROUTES.places);

  async function submit() {
    if (busy || !sells) return;
    setProblem(null);
    let checked: { name: string; startedOn: string } | null = null;
    if (!business) {
      if (!day && dayText.trim()) return setProblem(w.dayUnreadable);
      const result = checkBusinessDetails({ name, startedOn: day ?? "", cashText: "" });
      if (!result.ok) return setProblem(detailsProblemText(b, Object.values(result.problems)[0]!));
      checked = result.value;
    }
    let capital: ReturnType<typeof capitalEntry> | null = null;
    if (moneyText.trim() && !capitalSaved.current) {
      const money = parseNairaInput(moneyText);
      if (!money.ok && money.reason !== "empty") return setProblem(money.reason === "zero" ? b.cashZero : money.reason === "too-big" ? b.cashTooBig : b.cashUnreadable);
      if (money.ok) capital = capitalEntry(money.kobo, business?.startedOn ?? checked?.startedOn ?? dayKey(new Date()));
    }
    setBusy(true);
    try {
      // A business made before the question: what it sells is saved first (needs a connection, like the rest of this screen).
      if (business && !savedSells && online) await updateBusiness(queryClient, { sells });
      const outcome = await finishBusinessSetup({
        online,
        exists: !!business,
        create: () => createBusiness(queryClient, { name: checked!.name, startedOn: checked!.startedOn, sells }),
        capital,
        queue: async (entry) => {
          await saveBusinessEntry(entry);
          capitalSaved.current = true;
        },
        stamp: path === "BUSINESS" ? async () => setup.set({ finished: await markOnboarded() }) : null,
      });
      if (outcome === "done") return onDone();
      setProblem(copy.bizNeedsConnection);
    } catch (error) {
      // What they typed stays in the boxes. It may already exist (made on another phone), so ask again.
      void state.refetch();
      setProblem(setupProblem(error, lang, copy.bizNeedsConnection));
    } finally {
      setBusy(false);
    }
  }

  if (state.isLoading) {
    return (
      <StageScreen top={<BackButton label={copy.back} onPress={() => router.back()} />}>
        <StageSkeleton label={uiCopy(lang).loading} />
      </StageScreen>
    );
  }

  const footer = (
    <View className="gap-3">
      {problem ? <Notice text={problem} testID="setup-problem" /> : null}
      {/* Continue waits for what the business sells (required); Other is the way out */}
      <Button variant="stage-primary" label={copy.continue} busyLabel={copy.saving} busy={busy} disabled={!sells} onPress={() => void submit()} testID="setup-continue" />
    </View>
  );

  return (
    <StageScreen top={<BackButton label={copy.back} onPress={() => router.back()} />} progress={{ step, total, label: copy.stepOf(step, total) }} footer={footer}>
      <SetupTitle title={business && !busy ? copy.bizAlready(business.name) : copy.bizTitle} hint={business ? undefined : words.setupHint} />
      {!business || busy ? (
        <View className="mt-4 gap-4">
          <TextField tone="stage" label={copy.bizName} value={name} onChangeText={setName} placeholder={copy.bizNamePlaceholder} maxLength={NAME_MAX + 20} autoComplete="organization" autoCapitalize="words" testID="setup-biz-name" />
          {askSells ? <SellsQuestion words={words} sells={sells} onPick={(next) => setup.set({ sells: next })} lang={lang} /> : null}
          <TextField
            tone="stage"
            label={copy.bizStarted}
            value={dayText}
            onChangeText={setDayText}
            placeholder="6/11/2026"
            keyboardType="numbers-and-punctuation"
            helper={day ? dayWords(day) : w.dayLabelHint}
            testID="setup-biz-started"
          />
        </View>
      ) : askSells ? (
        <View className="mt-4">
          <SellsQuestion words={words} sells={sells} onPick={(next) => setup.set({ sells: next })} lang={lang} />
        </View>
      ) : null}
      <View className="mt-4 gap-2">
        <TextField tone="stage" label={`${copy.bizMoney} ${words.optional}`} value={moneyText} onChangeText={setMoneyText} placeholder={copy.bizMoneyPlaceholder} keyboardType="decimal-pad" helper={copy.bizMoneyHint} testID="setup-biz-money" />
        <View className="flex-row gap-2">
          {CHIPS.map((naira) => (
            <View key={naira} className="flex-1">
              <MoneyPick label={formatNaira(naira * 100).replace(",000", "k")} selected={moneyText === String(naira)} onPress={() => setMoneyText(moneyText === String(naira) ? "" : String(naira))} testID={`setup-biz-chip-${naira}`} />
            </View>
          ))}
        </View>
        {/* as drawn: always there; it empties the box (the money can be added later in Settings) */}
        <View className="self-start">
          <StageTextButton label={words.moneySkip} onPress={() => setMoneyText("")} testID="setup-biz-money-skip" accent />
        </View>
      </View>
      <View className="mt-4 flex-row items-start gap-2">
        <ShieldCheck size={16} strokeWidth={1.75} color={colour("outline-strong")} />
        <Text variant="body-sm" className="flex-1 text-pp-outline-strong">
          {copy.bizTrust}
        </Text>
      </View>
    </StageScreen>
  );
}

/** "What you sell" with its chips, and while nothing is picked, the line that says why Continue waits. */
function SellsQuestion({ words, sells, onPick, lang }: { words: BusinessOnboardingCopy; sells: BusinessSells | null; onPick: (next: BusinessSells) => void; lang: Lang }) {
  return (
    <View testID="setup-biz-sells">
      <Text variant="label-md" className="mb-2 text-pp-on-hero">
        {words.sellsLabel}
      </Text>
      <SellsChips tone="stage" value={sells} onChange={onPick} lang={lang} />
      {!sells ? (
        <Text variant="body-sm" className="mt-1.5 text-pp-outline-strong" testID="setup-biz-sells-hint">
          {words.sellsHint}
        </Text>
      ) : null}
    </View>
  );
}

/** One quick pick for the money put in. Four fit one row on a small phone: short labels, and colour (not a tick) shows the pick. */
function MoneyPick({ label, selected, onPress, testID }: { label: string; selected: boolean; onPress: () => void; testID: string }) {
  return (
    <Pressable
      onPress={onPress}
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ selected }}
      className={`h-touch items-center justify-center rounded-full px-1 active:opacity-90 ${selected ? "bg-pp-brand-on-dark" : "border border-pp-ink-muted bg-pp-hero"}`}
    >
      <Text variant="label-lg" tabular className={selected ? "text-pp-navy" : "text-pp-on-hero"}>
        {label}
      </Text>
    </Pressable>
  );
}
