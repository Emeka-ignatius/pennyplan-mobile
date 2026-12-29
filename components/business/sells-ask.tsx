import { useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { View } from "react-native";

import { deviceTourStore, type TourStore } from "@/components/onboarding/use-home-tour";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Text } from "@/components/ui/text";
import { useToast } from "@/components/ui/toast";
import type { BusinessSells } from "@/lib/business/business-sells";
import type { Lang } from "@/lib/lang";
import { friendlyError } from "@/lib/lang/messages";
import { businessOnboardingCopy } from "@/lib/messages-native/business-onboarding-copy";
import { updateBusiness } from "@/lib/queries/business";
import { ApiProblem } from "@/lib/query/api";

import { SellsChips } from "./sells-chips";

const key = (userId: string) => `pp-sells-asked:${userId}`;

/** "Not now" was tapped on this phone for this person: never asked again here (Settings › Your business still has it). Never throws. */
export function sellsAskDismissed(store: TourStore, userId: string): boolean {
  try {
    return store.getItem(key(userId)) === "1";
  } catch {
    return false;
  }
}

function rememberDismissed(store: TourStore, userId: string) {
  try {
    store.setItem(key(userId), "1");
  } catch {
    // not remembered: the card comes back next time, which is calm enough
  }
}

/**
 * A business set up before "What you sell" was asked (owner decision 29 Dec 2026): asked ONCE, calmly, as a card on Business Home.
 * It never blocks logging: the Add sheet works the same with or without an answer (no suggestions until then). "Save" sends
 * PATCH /v1/business { sells } (needs a connection; with none it says so and keeps the pick); "Not now" hides it on this phone for
 * good. Shown only while the business has no answer; once saved, the business's answer hides it everywhere.
 */
export function SellsAsk({ business, userId, lang, store = deviceTourStore }: { business: string; userId: string; lang: Lang; store?: TourStore }) {
  const words = businessOnboardingCopy(lang);
  const queryClient = useQueryClient();
  const toast = useToast();
  const [dismissed, setDismissed] = useState(() => sellsAskDismissed(store, userId));
  const [pick, setPick] = useState<BusinessSells | null>(null);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  if (dismissed) return null;

  async function save() {
    if (!pick || busy) return;
    setBusy(true);
    setNote(null);
    try {
      await updateBusiness(queryClient, { sells: pick });
      toast.show({ message: words.askSaved, tick: true, aboveNav: true });
    } catch (error) {
      // the pick stays; no signal is normal, so the words are calm
      if (error instanceof ApiProblem && !error.offline) {
        const message = friendlyError(error, lang);
        setNote(`${message.title}. ${message.body}`);
      } else setNote(words.askNeedsConnection);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card className="gap-3" testID="sells-ask">
      <View className="gap-1">
        <Text variant="title-md" accessibilityRole="header">
          {words.askTitle(business)}
        </Text>
        <Text variant="body-sm" className="text-pp-ink-muted">
          {words.askBody}
        </Text>
      </View>
      <SellsChips value={pick} onChange={setPick} lang={lang} disabled={busy} />
      {note ? (
        <Text variant="body-sm" className="text-pp-ink-muted" accessibilityLiveRegion="polite" testID="sells-ask-note">
          {note}
        </Text>
      ) : null}
      <View className="flex-row gap-2">
        <View className="flex-1">
          <Button
            variant="ghost"
            label={words.askLater}
            disabled={busy}
            onPress={() => {
              rememberDismissed(store, userId);
              setDismissed(true);
            }}
            testID="sells-ask-later"
          />
        </View>
        <View className="flex-1">
          <Button label={words.askSave} busyLabel={words.askSaving} busy={busy} disabled={!pick} onPress={() => void save()} testID="sells-ask-save" />
        </View>
      </View>
    </Card>
  );
}
