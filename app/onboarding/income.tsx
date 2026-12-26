import { router } from "expo-router";
import { View } from "react-native";

import { IncomeTiles } from "@/components/onboarding/income-tiles";
import { BackButton, SetupTitle } from "@/components/onboarding/parts";
import { useSetup } from "@/components/onboarding/setup-context";
import { nextScreen, ONBOARDING_ROUTES, stepOf } from "@/components/onboarding/setup-path";
import { StageScreen } from "@/components/pp/stage-screen";
import { Button } from "@/components/ui/button";

/**
 * P1-Onboard2: how money comes in (the personal path). Nothing is saved here: it is saved with the channels on the next
 * screen, last, because that save is what finishes setup (the web's order).
 */
export default function Income() {
  const setup = useSetup();
  const { copy } = setup;
  const { step, total } = stepOf("income", "PERSONAL");
  const name = setup.name.trim() || null;

  return (
    <StageScreen
      top={<BackButton label={copy.back} onPress={() => router.back()} />}
      progress={{ step, total, label: copy.stepOf(step, total) }}
      footer={<Button variant="stage-primary" label={copy.continue} disabled={!setup.income} onPress={() => router.push(ONBOARDING_ROUTES[nextScreen("income", "PERSONAL") ?? "channels"])} testID="setup-continue" />}
    >
      <SetupTitle title={copy.incomeTitle(name)} hint={copy.incomeHint} />
      <View className="mt-5">
        <IncomeTiles copy={copy} value={setup.income} onChange={(income) => setup.set({ income })} />
      </View>
    </StageScreen>
  );
}
