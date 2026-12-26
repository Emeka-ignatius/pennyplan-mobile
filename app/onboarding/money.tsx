import { router } from "expo-router";
import { useState } from "react";
import { View } from "react-native";

import { CHANNELS, isPicked, QUICK_CHANNELS, toggleChannel } from "@/components/onboarding/channels";
import { IncomeTiles } from "@/components/onboarding/income-tiles";
import { BackButton, ChannelPill, DashedPill, SetupTitle } from "@/components/onboarding/parts";
import { savePersonalMoney, setupProblem } from "@/components/onboarding/setup-actions";
import { useSetup } from "@/components/onboarding/setup-context";
import { ONBOARDING_ROUTES, stepOf } from "@/components/onboarding/setup-path";
import { StageScreen } from "@/components/pp/stage-screen";
import { Notice } from "@/components/shell/notice";
import { Button } from "@/components/ui/button";
import { Text } from "@/components/ui/text";

/**
 * "Your own money", screen 3 of the Both path (SPEC_BUSINESS_ONBOARDING.md section 3): how money comes in (required:
 * it ends the personal setup) and, optionally, where it lives (the wallets and Cash, "Show more places" for the rest).
 * Saved exactly like the personal path's channels screen, then on to the first sale (the Business agent's screen).
 *
 * No artboard draws this screen; it is the web's, built from the P1-Onboard2 and 3 pieces (reported).
 */
export default function OwnMoney() {
  const setup = useSetup();
  const { copy, lang, picked } = setup;
  const { step, total } = stepOf("money", "BOTH");
  const [allPlaces, setAllPlaces] = useState(false);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  async function finish() {
    if (!setup.income) return;
    setBusy(true);
    setProblem(null);
    try {
      const { accounts, me } = await savePersonalMoney({ income: setup.income, picked });
      setup.set({ accounts, finished: me });
      router.push(ONBOARDING_ROUTES.sale);
    } catch (error) {
      setProblem(setupProblem(error, lang, copy.couldNotSave));
    } finally {
      setBusy(false);
    }
  }

  const footer = (
    <View className="gap-3">
      {problem ? <Notice text={problem} testID="setup-problem" /> : null}
      <Button variant="stage-primary" label={copy.continue} busyLabel={copy.saving} busy={busy} disabled={!setup.income} onPress={() => void finish()} testID="setup-continue" />
    </View>
  );

  return (
    <StageScreen top={<BackButton label={copy.back} onPress={() => router.back()} />} progress={{ step, total, label: copy.stepOf(step, total) }} footer={footer}>
      <SetupTitle title={copy.moneyTitle} hint={copy.moneyHint} />
      <View className="mt-4">
        <IncomeTiles copy={copy} value={setup.income} onChange={(income) => setup.set({ income })} compact />
      </View>
      <Text variant="label-md" className="mt-4 text-pp-outline-strong" accessibilityRole="header">
        {copy.moneyWhere}
      </Text>
      <View className="mt-2 flex-row flex-wrap gap-2">
        {(allPlaces ? CHANNELS : QUICK_CHANNELS).map((c) => (
          <ChannelPill key={c.name} label={c.label} selected={isPicked(picked, c.name)} onPress={() => setup.set({ picked: toggleChannel(picked, c) })} testID={`setup-channel-${c.name}`} />
        ))}
        {!allPlaces ? <DashedPill label={copy.moneyMore} onPress={() => setAllPlaces(true)} testID="setup-more-places" /> : null}
      </View>
    </StageScreen>
  );
}
