import { router } from "expo-router";
import { useState } from "react";
import { View } from "react-native";

import { BackButton, SetupTitle } from "@/components/onboarding/parts";
import { PlacePicker } from "@/components/onboarding/place-picker";
import { useSetup } from "@/components/onboarding/setup-context";
import { SETTING_UP_ROUTE, stepOf } from "@/components/onboarding/setup-path";
import { StageScreen } from "@/components/pp/stage-screen";
import { Notice } from "@/components/shell/notice";
import { Button } from "@/components/ui/button";
import { Text } from "@/components/ui/text";

/**
 * P1-Onboard3: where money lives, any number of places (labels for tagging spends; PennyPlan never connects to them).
 * "Finish setup" opens Setting up (P1-SettingUp, `setting-up.tsx`), which does the saving while it shows it: the places
 * picked (skipping any the person already has), then how money comes in, last (that finishes setup on the server, as on
 * the web). What was picked stays in the setup state, so coming back here after a stop shows it all. The gate is not
 * moved yet: the first-spend screen comes after Setting up.
 *
 * "Add another" sits in each section (as on the web), so a bank typed in Banks is saved as a bank; the artboard draws
 * one, in "Off the app" only (reported).
 */
export default function Channels() {
  const setup = useSetup();
  const { copy, picked } = setup;
  const { step, total } = stepOf("channels", "PERSONAL");
  const [problem, setProblem] = useState<string | null>(null);

  function finish() {
    if (!setup.income) return router.back(); // how money comes in is needed first
    router.push(SETTING_UP_ROUTE);
  }

  const footer = (
    <View className="gap-2.5">
      <Text variant="body-sm" className="text-center text-pp-outline-strong" numberOfLines={1} accessibilityLiveRegion="polite" testID="setup-picked">
        {copy.picked(picked.map((c) => c.label))}
      </Text>
      {problem ? <Notice text={problem} testID="setup-problem" /> : null}
      <Button variant="stage-primary" label={copy.finish} onPress={finish} testID="setup-finish" />
    </View>
  );

  return (
    <StageScreen top={<BackButton label={copy.back} onPress={() => router.back()} />} progress={{ step, total, label: copy.stepOf(step, total) }} footer={footer}>
      <SetupTitle title={copy.channelsTitle} hint={copy.channelsHint} />
      <PlacePicker copy={copy} picked={picked} onChange={(next) => setup.set({ picked: next })} onProblem={setProblem} />
    </StageScreen>
  );
}
