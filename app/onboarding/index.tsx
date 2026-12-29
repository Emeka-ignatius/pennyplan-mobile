import { useQueryClient } from "@tanstack/react-query";
import { router } from "expo-router";
import { useEffect, useRef, useState } from "react";
import { View } from "react-native";

import { OtherAccountLink } from "@/components/business/other-account";
import { ChoiceTile, SetupHeading, SetupTitle, StageSkeleton } from "@/components/onboarding/parts";
import { markOnboarded, saveAboutYou, setupProblem } from "@/components/onboarding/setup-actions";
import { useSeedFrom, useSetup } from "@/components/onboarding/setup-context";
import { nextScreen, ONBOARDING_ROUTES, resumeAt, setupScreens, stepOf, type UseFor } from "@/components/onboarding/setup-path";
import { StageScreen } from "@/components/pp/stage-screen";
import { Notice } from "@/components/shell/notice";
import { Button } from "@/components/ui/button";
import { Text } from "@/components/ui/text";
import { TextField } from "@/components/ui/text-field";
import { needsOnboarding } from "@/lib/auth/gate";
import { pickerLanguages } from "@/lib/lang";
import { langOf, onboardingText } from "@/lib/messages-native/onboarding-copy";
import { uiCopy } from "@/lib/messages-native/ui-copy";
import { useMe } from "@/lib/queries/me";
import { useBusinessState } from "@/lib/queries/onboarding";

/** The languages the web offers, in its order (lib/i18n/languages.ts; owner decision 29 Dec 2026), each shown in its own name. */
const LANGUAGES = pickerLanguages().map((l) => l.code);
const USES: UseFor[] = ["PERSONAL", "BUSINESS", "BOTH"];

/**
 * P1-Onboard1: name, language and, where the server has Business mode, "What will you use PennyPlan for?" (one choice,
 * none preselected). Saved together with PATCH /v1/me, as the web does. That answer picks the next screens. Someone who
 * left a business path halfway comes back where they left off (`resumeAt`).
 */
export default function AboutYou() {
  const queryClient = useQueryClient();
  const me = useMe();
  const business = useBusinessState();
  const setup = useSetup();
  useSeedFrom(me.data);
  // This screen speaks the language the account already has; the next ones speak the one chosen here.
  const lang = langOf(me.data?.language);
  const copy = onboardingText(lang);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const resumed = useRef(false);

  const useFor = setup.answer ?? me.data?.useFor ?? null;
  // Business mode can be switched off on the server: then nobody is asked, and everyone gets the personal screens.
  const bizAvailable = business.data ? business.data.available : !!useFor && useFor !== "PERSONAL";
  const path: UseFor = bizAvailable && useFor ? useFor : "PERSONAL";

  // Coming back to an unfinished business path: open where they left off, not at the start (the web's resume rule).
  const savedUse = me.data?.useFor ?? null;
  const resuming = !!me.data && needsOnboarding(me.data) && !!savedUse && savedUse !== "PERSONAL";
  const waitingToResume = resuming && business.isLoading;
  useEffect(() => {
    if (resumed.current || !me.data || business.isLoading) return;
    resumed.current = true;
    if (!resuming || !business.data?.available) return;
    const at = resumeAt({ useFor: savedUse, hasBusiness: !!business.data.business });
    // If the stamp does not reach the server, they are simply brought back here next time.
    if (at.stamp) void markOnboarded().then((finished) => setup.set({ finished }), () => undefined);
    if (at.step > 1) router.push(ONBOARDING_ROUTES[setupScreens(savedUse)[at.step - 1]]);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- runs once, when both answers are known
  }, [me.data, business.isLoading, business.data, resuming, savedUse]);

  async function save() {
    if (!setup.name.trim()) return setProblem(copy.nameNeeded);
    if (bizAvailable && !useFor) return setProblem(copy.useNeeded);
    setBusy(true);
    setProblem(null);
    try {
      await saveAboutYou(queryClient, { name: setup.name, language: setup.language, useFor: bizAvailable ? useFor : null });
      router.push(ONBOARDING_ROUTES[nextScreen("name", path) ?? "income"]);
    } catch (error) {
      setProblem(setupProblem(error, lang, copy.couldNotSave)); // what they typed and chose stays on screen
    } finally {
      setBusy(false);
    }
  }

  if (me.isPending || waitingToResume) {
    return (
      <StageScreen>
        <StageSkeleton label={uiCopy(lang).loading} />
      </StageScreen>
    );
  }

  const { step, total } = stepOf("name", path);
  const footer = (
    <View className="gap-3">
      {problem ? <Notice text={problem} testID="setup-problem" /> : null}
      <Button
        variant="stage-primary"
        label={copy.continue}
        busyLabel={copy.saving}
        busy={busy}
        // as drawn: Continue waits for the use question while it is asked
        disabled={bizAvailable && !useFor}
        onPress={() => void save()}
        testID="setup-continue"
      />
    </View>
  );

  return (
    <StageScreen progress={{ step, total, label: copy.stepOf(step, total) }} footer={footer}>
      <SetupTitle title={copy.nameTitle} />
      <TextField
        tone="stage"
        className="mt-4"
        label={copy.nameLabel}
        value={setup.name}
        onChangeText={(name) => setup.set({ name })}
        placeholder={copy.namePlaceholder}
        maxLength={80}
        autoComplete="given-name"
        textContentType="givenName"
        autoCapitalize="words"
        returnKeyType="done"
        testID="setup-name"
      />

      <SetupHeading hint={copy.languageHint}>{copy.languageTitle}</SetupHeading>
      <View className="mt-3 flex-row flex-wrap gap-2" accessibilityRole="radiogroup" accessibilityLabel={copy.languageTitle}>
        {LANGUAGES.map((code) => (
          // three to a row, as the web's setup does on a small screen with the use question below
          <View key={code} className="w-[31.5%]">
            <ChoiceTile title={copy.languages[code].name} hint={copy.languages[code].sample} selected={setup.language === code} onPress={() => setup.set({ language: code })} role="radio" testID={`setup-language-${code}`} />
          </View>
        ))}
      </View>

      {bizAvailable ? (
        <>
          <SetupHeading>{copy.useTitle}</SetupHeading>
          <View className="mt-2.5 flex-row gap-2" accessibilityRole="radiogroup" accessibilityLabel={copy.useTitle}>
            {USES.map((value) => (
              <View key={value} className="flex-1">
                <ChoiceTile title={copy.uses[value].label} hint={copy.uses[value].hint} selected={useFor === value} onPress={() => setup.set({ answer: value })} size="tall" role="radio" testID={`setup-use-${value}`} />
              </View>
            ))}
          </View>
          <Text variant="body-sm" className="mt-2 text-pp-outline-strong">
            {copy.useHint}
          </Text>
          {useFor === "BUSINESS" || useFor === "BOTH" ? <OtherAccountLink lang={lang} /> : null}
        </>
      ) : null}
    </StageScreen>
  );
}
