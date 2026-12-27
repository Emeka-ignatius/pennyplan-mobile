import { router } from "expo-router";
import { useState } from "react";
import { View } from "react-native";

import { CHANNELS, customChannel, isCustom, isPicked, toggleChannel, withChannel, type Channel } from "@/components/onboarding/channels";
import { BackButton, ChannelPill, DashedPill, GroupLabel, SetupTitle } from "@/components/onboarding/parts";
import { useSetup } from "@/components/onboarding/setup-context";
import { SETTING_UP_ROUTE, stepOf } from "@/components/onboarding/setup-path";
import { StageScreen } from "@/components/pp/stage-screen";
import { Notice } from "@/components/shell/notice";
import { Button } from "@/components/ui/button";
import { Text } from "@/components/ui/text";
import { TextField } from "@/components/ui/text-field";

const GROUPS = [
  { group: "WALLET", title: "groupWallets" },
  { group: "BANK", title: "groupBanks" },
  { group: "OFF", title: "groupOff" },
] as const;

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
  const { copy, lang, picked } = setup;
  const { step, total } = stepOf("channels", "PERSONAL");
  const [adding, setAdding] = useState<Channel["group"] | null>(null);
  const [typed, setTyped] = useState("");
  const [problem, setProblem] = useState<string | null>(null);

  const setPicked = (next: Channel[]) => setup.set({ picked: next });

  function addTyped() {
    if (!adding) return;
    const next = customChannel(typed, adding); // filed by the section it was typed in: a bank stays a bank
    if (!next) return setProblem(copy.addNeedsName);
    setProblem(null);
    setPicked(withChannel(picked, next));
    setTyped("");
    setAdding(null);
  }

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
      {GROUPS.map(({ group, title }) => (
        <View key={group} accessibilityLabel={copy[title]}>
          <GroupLabel>{copy[title]}</GroupLabel>
          <View className="mt-2 flex-row flex-wrap gap-2">
            {[...CHANNELS.filter((c) => c.group === group), ...picked.filter((c) => isCustom(c) && c.group === group)].map((c) => (
              <ChannelPill key={c.name} label={c.label} selected={isPicked(picked, c.name)} onPress={() => setPicked(toggleChannel(picked, c))} testID={`setup-channel-${c.name}`} />
            ))}
            {adding !== group ? (
              <DashedPill
                label={copy.addAnother}
                accessibilityLabel={`${copy.addAnother}: ${copy[title]}`}
                onPress={() => {
                  setProblem(null);
                  setTyped("");
                  setAdding(group);
                }}
                testID={`setup-add-${group}`}
              />
            ) : null}
          </View>
          {adding === group ? (
            <View className="mt-2 flex-row items-end gap-2">
              <TextField
                tone="stage"
                className="flex-1"
                label={`${copy.addAnother}: ${copy[title]}`}
                value={typed}
                onChangeText={setTyped}
                placeholder={copy.addPlaceholder[group]}
                maxLength={40}
                autoFocus
                returnKeyType="done"
                onSubmitEditing={addTyped}
                testID="setup-add-input"
              />
              <Button variant="stage-secondary" label={copy.addButton} fullWidth={false} onPress={addTyped} testID="setup-add-save" />
            </View>
          ) : null}
        </View>
      ))}
    </StageScreen>
  );
}
