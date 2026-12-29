import { useQueryClient } from "@tanstack/react-query";
import { router, useFocusEffect, usePreventRemove } from "expo-router";
import { useCallback, useEffect, useMemo, useRef } from "react";
import { View } from "react-native";

import { BusinessBuildingCard } from "@/components/onboarding/business-building-card";
import { BackButton, SetupTitle } from "@/components/onboarding/parts";
import { readCategoriesWith, SETUP_STEPS, type SettingUpDeps, type SetupProgress, type SetupStep, type StepState } from "@/components/onboarding/setting-up";
import { BuildingCard, ChecklistRow, Enter, rise } from "@/components/onboarding/setting-up-parts";
import { markOnboarded } from "@/components/onboarding/setup-actions";
import { useSetup } from "@/components/onboarding/setup-context";
import { nextScreen, ONBOARDING_ROUTES, stepOf, type UseFor } from "@/components/onboarding/setup-path";
import { useCalmMotion, useRevealClock, useSettingUpRun } from "@/components/onboarding/use-setting-up";
import { StageScreen } from "@/components/pp/stage-screen";
import { Notice } from "@/components/shell/notice";
import { Button } from "@/components/ui/button";
import { Text } from "@/components/ui/text";
import { businessOnboardingCopy } from "@/lib/messages-native/business-onboarding-copy";
import { useMe } from "@/lib/queries/me";
import { createAccount, listAccounts, saveMe, useBusinessState } from "@/lib/queries/onboarding";

/**
 * The business paths (B3-SettingUp): the same screen after step 3 (B3-Channels for My business, B3-BothStep3 for Both), with the
 * business card ("Getting De-Foodies ready"), the business rows, and "You're set. Log your first sale" to B2-FirstSale. Both saves
 * how money comes in last, as the personal path does; My business has no income question, so the last step stamps setup as finished
 * (or keeps the stamp the business screen already got). Nothing goes into keys.me here either.
 *
 * P1-SettingUp: shown after "Finish setup" (P1-Onboard3) while the personal setup is saved, so the person sees it being
 * built instead of a busy button. The work (components/onboarding/setting-up.ts) starts as the screen opens and is never
 * slowed down: create the places picked, read the categories, then save how money comes in (last; it finishes setup on
 * the server). Each checklist row ticks only when its step is really done, and not before its moment in the build-up;
 * the button rises in once all three are done and the screen has shown for at least `REVEAL_AT.ready`.
 *
 * A step that stops (no signal, a server problem) stops calmly with the words and "Try again", which does only what did
 * not finish. What was picked is kept in the setup state. Back works only when nothing is in flight. The gate is not
 * moved here: the first-spend screen still comes next and ends setup.
 */
export default function SettingUp() {
  const queryClient = useQueryClient();
  const setup = useSetup();
  const { copy, lang, picked, income, name } = setup;
  const me = useMe();
  const businessState = useBusinessState();
  const calm = useCalmMotion();
  const path: UseFor = setup.answer ?? me.data?.useFor ?? "PERSONAL";
  const forBusiness = path !== "PERSONAL";
  const words = businessOnboardingCopy(lang);
  const businessName = businessState.data?.business?.name ?? null;
  const { step, total } = stepOf(path === "BUSINESS" ? "places" : path === "BOTH" ? "money" : "channels", path);

  const deps = useMemo<SettingUpDeps>(() => ({ saveMe, listAccounts, createAccount, readyCategories: readCategoriesWith(queryClient) }), [queryClient]);
  const setSetup = setup.set;
  const onProgress = useMemo(
    () => (p: SetupProgress) => setSetup({ ...(p.accounts && { accounts: p.accounts }), ...(p.me && { finished: p.me }) }),
    [setSetup],
  );
  // My business: no income question; the business screen usually stamped setup already (kept in `finished`)
  const finished = setup.finished;
  const finish = useMemo(() => (path === "BUSINESS" ? () => (finished ? Promise.resolve(finished) : markOnboarded()) : undefined), [path, finished]);
  const run = useSettingUpRun({ income, finish, picked, deps, lang, couldNotSave: copy.couldNotSave, onProgress });
  const passed = useRevealClock(calm);

  // Start once as the screen opens (a second mount in development's strict mode starts nothing more).
  const started = useRef(false);
  const { start } = run;
  useEffect(() => {
    if (started.current) return;
    started.current = true;
    if (!income && path !== "BUSINESS") return router.back(); // how money comes in is needed first
    void start();
  }, [income, path, start]);

  // The phone's Back button and gesture leave only when nothing is in flight.
  usePreventRemove(run.running);

  /** What a row shows now: a finished step keeps turning until its moment in the build-up. */
  const shown = (id: SetupStep): StepState => {
    const real = run.steps[id];
    return real === "done" && !passed[id] ? "working" : real;
  };
  const allDone = SETUP_STEPS.every((id) => run.steps[id] === "done");
  const ready = allDone && passed.ready;

  // One tap opens the first-spend screen once; coming back here (its Back) lets the button go on again.
  const left = useRef(false);
  useFocusEffect(
    useCallback(() => {
      left.current = false;
    }, []),
  );
  const goOn = () => {
    if (left.current) return;
    left.current = true;
    router.push(forBusiness ? ONBOARDING_ROUTES.sale : ONBOARDING_ROUTES[nextScreen("channels", "PERSONAL") ?? "first"]);
  };

  const rows: { id: SetupStep; label: string }[] = [
    { id: "places", label: copy.settingUpPlaces(picked.map((c) => c.label)) },
    { id: "categories", label: forBusiness ? words.settingUpCategories : copy.settingUpCategories },
    { id: "home", label: forBusiness ? words.settingUpHome : copy.settingUpHome },
  ];

  const nextButton = (
    <View className="gap-2.5">
      <Button variant="stage-primary" label={forBusiness ? words.settingUpReady : copy.settingUpReady} onPress={goOn} testID={ready ? "setting-up-next" : undefined} disabled={!ready} />
      <Text variant="body-sm" className="text-center text-pp-outline-strong">
        {copy.settingUpNoSignal}
      </Text>
    </View>
  );

  const footer = run.problem ? (
    <View className="gap-3">
      <Notice text={run.problem} testID="setup-problem" />
      <Button variant="stage-primary" label={copy.settingUpTryAgain} busy={run.running} onPress={() => void start()} testID="setting-up-retry" />
    </View>
  ) : ready ? (
    <Enter entering={rise(0, calm)}>{nextButton}</Enter>
  ) : (
    // Holds the button's place so nothing jumps when it rises in; hidden and not pressable until then.
    <View style={{ opacity: 0 }} accessibilityElementsHidden importantForAccessibility="no-hide-descendants" pointerEvents="none" testID="setting-up-waiting">
      {nextButton}
    </View>
  );

  return (
    <StageScreen
      top={run.problem && !run.running ? <BackButton label={copy.back} onPress={() => router.back()} /> : undefined}
      progress={{ step, total, label: copy.settingUpProgress(step, total) }}
      footer={footer}
    >
      {forBusiness ? (
        <>
          <SetupTitle title={businessName ? words.settingUpTitle(businessName, name) : copy.settingUpTitle(name)} hint={words.settingUpHint} />
          <BusinessBuildingCard business={businessName ?? ""} picked={picked} words={words} lang={lang} calm={calm} />
        </>
      ) : (
        <>
          <SetupTitle title={copy.settingUpTitle(name)} hint={copy.settingUpHint} />
          <BuildingCard copy={copy} picked={picked} calm={calm} />
        </>
      )}
      <View className="mt-12 gap-1" accessibilityLiveRegion="polite" testID="setting-up-checklist">
        {rows.map(({ id, label }) => (
          <ChecklistRow key={id} label={label} shown={shown(id)} stateWords={copy.settingUpRowState[shown(id)]} calm={calm} testID={`setting-up-${id}`} />
        ))}
      </View>
    </StageScreen>
  );
}
