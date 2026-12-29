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
import { businessOnboardingCopy } from "@/lib/messages-native/business-onboarding-copy";

/**
 * "Where do your sales and costs go?" (B3-Channels), screen 3 of 4 on the My business path: the wallets, banks and places off the
 * app where customers pay and suppliers are paid from, any number, none needed. Labels for tagging each sale and cost (the Add
 * sheet's "How they paid"); PennyPlan never connects to them. Continue opens Setting up (B3-SettingUp), which saves them.
 *
 * "Add another" sits in each section, as on the personal screen (P1-Onboard3), so a bank typed in Banks is saved as a bank; the
 * artboard draws one, in "Off the app" only (reported).
 */
export default function SalesPlaces() {
  const setup = useSetup();
  const { copy, lang, picked } = setup;
  const words = businessOnboardingCopy(lang);
  const { step, total } = stepOf("places", "BUSINESS");
  const [problem, setProblem] = useState<string | null>(null);

  const footer = (
    <View className="gap-2.5">
      <Text variant="body-sm" className="text-center text-pp-outline-strong" numberOfLines={1} accessibilityLiveRegion="polite" testID="setup-picked">
        {copy.picked(picked.map((c) => c.label))}
      </Text>
      {problem ? <Notice text={problem} testID="setup-problem" /> : null}
      <Button variant="stage-primary" label={copy.continue} onPress={() => router.push(SETTING_UP_ROUTE)} testID="setup-continue" />
    </View>
  );

  return (
    <StageScreen top={<BackButton label={copy.back} onPress={() => router.back()} />} progress={{ step, total, label: copy.stepOf(step, total) }} footer={footer}>
      <SetupTitle title={words.placesTitle} hint={words.placesHint} />
      <PlacePicker copy={copy} picked={picked} onChange={(next) => setup.set({ picked: next })} onProblem={setProblem} />
    </StageScreen>
  );
}
