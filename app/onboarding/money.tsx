import { router } from "expo-router";
import { useState } from "react";
import { View } from "react-native";

import { IncomeTiles } from "@/components/onboarding/income-tiles";
import { BackButton, SetupHeading, SetupTitle } from "@/components/onboarding/parts";
import { PlacePicker } from "@/components/onboarding/place-picker";
import { useSetup } from "@/components/onboarding/setup-context";
import { SETTING_UP_ROUTE, stepOf } from "@/components/onboarding/setup-path";
import { StageScreen } from "@/components/pp/stage-screen";
import { Notice } from "@/components/shell/notice";
import { Button } from "@/components/ui/button";
import { Text } from "@/components/ui/text";
import { businessOnboardingCopy } from "@/lib/messages-native/business-onboarding-copy";

/**
 * "Money in, and where it lives" (B3-BothStep3), screen 3 of 4 on the Both path: how money comes in (required: it ends the personal
 * setup and sets what's safe to spend) and every place money lives, business and personal, in one wrap with "Add another" (none
 * needed). Continue opens Setting up (B3-SettingUp), which saves the places, then how money comes in, then goes on to the first sale.
 */
export default function OwnMoney() {
  const setup = useSetup();
  const { copy, lang, picked } = setup;
  const words = businessOnboardingCopy(lang);
  const { step, total } = stepOf("money", "BOTH");
  const [problem, setProblem] = useState<string | null>(null);

  const footer = (
    <View className="gap-2.5">
      <Text variant="body-sm" className="text-center text-pp-outline-strong" numberOfLines={1} accessibilityLiveRegion="polite" testID="setup-picked">
        {copy.picked(picked.map((c) => c.label))}
      </Text>
      {problem ? <Notice text={problem} testID="setup-problem" /> : null}
      <Button variant="stage-primary" label={copy.continue} disabled={!setup.income} onPress={() => router.push(SETTING_UP_ROUTE)} testID="setup-continue" />
    </View>
  );

  return (
    <StageScreen top={<BackButton label={copy.back} onPress={() => router.back()} />} progress={{ step, total, label: copy.stepOf(step, total) }} footer={footer}>
      <SetupTitle title={words.bothTitle} />
      <SetupHeading hint={words.bothInHint}>{words.bothIn}</SetupHeading>
      <View className="mt-2.5">
        <IncomeTiles copy={copy} value={setup.income} onChange={(income) => setup.set({ income })} compact />
      </View>
      <SetupHeading hint={words.bothWhereHint}>{words.bothWhere}</SetupHeading>
      <View className="mt-2.5">
        <PlacePicker layout="flat" copy={copy} picked={picked} onChange={(next) => setup.set({ picked: next })} onProblem={setProblem} />
      </View>
    </StageScreen>
  );
}
