import { useState } from "react";
import { View } from "react-native";

import { Button } from "@/components/ui/button";
import { TextField } from "@/components/ui/text-field";
import type { OnboardingText } from "@/lib/messages-native/onboarding-copy";

import { CHANNELS, customChannel, isCustom, isPicked, toggleChannel, withChannel, type Channel } from "./channels";
import { ChannelPill, DashedPill, GroupLabel } from "./parts";

const GROUPS = [
  { group: "WALLET", title: "groupWallets" },
  { group: "BANK", title: "groupBanks" },
  { group: "OFF", title: "groupOff" },
] as const;

/**
 * The places a person keeps money, as pills they switch on and off, with "Add another" to type one in: P1-Onboard3 (My spending),
 * B3-Channels (My business) and B3-BothStep3 (Both) all use it. Labels for tagging only; PennyPlan never connects to them.
 *
 * `layout="groups"`: Wallets · Banks · Off the app, each with its own "Add another" (a bank typed in Banks is saved as a bank).
 * `layout="flat"`: every place in one wrap (B3-BothStep3), one "Add another" at the end (saved as "off the app").
 * `onProblem` hears the words for a typed name that is too short (null clears it); the screen shows them by its button.
 */
export function PlacePicker({ copy, picked, onChange, onProblem, layout = "groups" }: { copy: OnboardingText; picked: Channel[]; onChange: (next: Channel[]) => void; onProblem: (words: string | null) => void; layout?: "groups" | "flat" }) {
  const [adding, setAdding] = useState<Channel["group"] | null>(null);
  const [typed, setTyped] = useState("");

  function addTyped() {
    if (!adding) return;
    const next = customChannel(typed, adding); // filed by the section it was typed in: a bank stays a bank
    if (!next) return onProblem(copy.addNeedsName);
    onProblem(null);
    onChange(withChannel(picked, next));
    setTyped("");
    setAdding(null);
  }

  const pills = (list: Channel[]) =>
    list.map((c) => <ChannelPill key={c.name} label={c.label} selected={isPicked(picked, c.name)} onPress={() => onChange(toggleChannel(picked, c))} testID={`setup-channel-${c.name}`} />);

  const addButton = (group: Channel["group"], label: string) =>
    adding !== group ? (
      <DashedPill
        label={copy.addAnother}
        accessibilityLabel={label}
        onPress={() => {
          onProblem(null);
          setTyped("");
          setAdding(group);
        }}
        testID={`setup-add-${group}`}
      />
    ) : null;

  const addBox = (group: Channel["group"], label: string) =>
    adding === group ? (
      <View className="mt-2 flex-row items-end gap-2">
        <TextField
          tone="stage"
          className="flex-1"
          label={label}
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
    ) : null;

  if (layout === "flat") {
    return (
      <View>
        <View className="flex-row flex-wrap gap-2">
          {pills([...CHANNELS, ...picked.filter(isCustom)])}
          {addButton("OFF", copy.addAnother)}
        </View>
        {addBox("OFF", copy.addAnother)}
      </View>
    );
  }

  return (
    <>
      {GROUPS.map(({ group, title }) => (
        <View key={group} accessibilityLabel={copy[title]}>
          <GroupLabel>{copy[title]}</GroupLabel>
          <View className="mt-2 flex-row flex-wrap gap-2">
            {pills([...CHANNELS.filter((c) => c.group === group), ...picked.filter((c) => isCustom(c) && c.group === group)])}
            {addButton(group, `${copy.addAnother}: ${copy[title]}`)}
          </View>
          {addBox(group, `${copy.addAnother}: ${copy[title]}`)}
        </View>
      ))}
    </>
  );
}
