import { useQueryClient } from "@tanstack/react-query";
import { router } from "expo-router";
import { useState } from "react";
import { ScrollView, View } from "react-native";

import { useLang, useOnline } from "@/components/home/hooks";
import { OfflineBanner } from "@/components/home/offline-banner";
import { Button } from "@/components/ui/button";
import { Text } from "@/components/ui/text";
import { useToast } from "@/components/ui/toast";
import { usePhone } from "@/lib/auth/phone";
import { friendlyError, type ErrorLike } from "@/lib/messages/messages";
import { businessNativeCopy, businessWords } from "@/lib/messages-native/business-copy";
import { updateBusiness } from "@/lib/queries/business";

import { BusinessPaused } from "./home-parts";
import { useAppSide } from "./use-app-side";

/** What a turned-off business shows on a business tab: the business-only paused screen, or (someone with both) the old note. */
export function BusinessPausedScreen() {
  const lang = useLang();
  const { side } = useAppSide();
  if (side === "business-only") return <BusinessOnlyPaused />;
  return <BusinessPaused onSettings={() => router.push("/business/settings")} lang={lang} />;
}

/** True when the press never reached the server (no signal): a calm line, not a problem. */
const noSignal = (error: unknown): boolean => error instanceof TypeError || !!(error as ErrorLike | null)?.offline;

/**
 * A business-only person whose business is turned off (owner decision, Dec 2026): they stay on the business side and see this,
 * not the personal side. One orange action turns it back on (PATCH /v1/business `paused: false`); the business Home then comes
 * back by itself, because the answer goes straight into the business cache. Nothing is deleted or changed but `paused`.
 * A press that does not go through keeps them here with calm words: with no signal, that it needs the internet; otherwise the
 * usual kind message. Business settings (the use choice, where "My spending" moves them to the personal side) is the second way out.
 */
export function BusinessOnlyPaused() {
  const lang = useLang();
  const b = businessWords(lang);
  const w = businessNativeCopy(lang);
  const queryClient = useQueryClient();
  const toast = useToast();
  const phone = usePhone();
  const online = useOnline();
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<{ title: string | null; body: string } | null>(null);
  const offline = online === false || phone.sync === "offline";

  async function turnOn() {
    if (busy) return;
    setBusy(true);
    setProblem(null);
    try {
      await updateBusiness(queryClient, { paused: false });
      toast.show({ message: b.turnedOnAgain, aboveNav: true });
      router.navigate("/business");
    } catch (error) {
      if (noSignal(error)) setProblem({ title: null, body: w.pausedOnlyNeedsSignal });
      else {
        const words = friendlyError(error, lang);
        setProblem({ title: words.title, body: words.body });
      }
    } finally {
      setBusy(false);
    }
  }

  return (
    <View className="flex-1 bg-pp-canvas">
      {offline ? <OfflineBanner pending={phone.pending} lang={lang} /> : null}
      <ScrollView contentContainerClassName="gap-4 px-4 pb-8 pt-6" testID="biz-paused-only">
        <Text variant="headline-md" accessibilityRole="header">
          {w.pausedOnlyTitle}
        </Text>
        <Text variant="body-md" className="text-pp-ink-muted">
          {w.pausedOnlyBody}
        </Text>
        {problem ? (
          <View accessibilityLiveRegion="polite" className="gap-1 rounded-pp-md bg-pp-warning-container p-3" testID="biz-paused-problem">
            {problem.title ? (
              <Text variant="body-md" weight="semibold" className="text-pp-ink">
                {problem.title}
              </Text>
            ) : null}
            <Text variant="body-sm" className="text-pp-ink">
              {problem.body}
            </Text>
          </View>
        ) : null}
        <Button label={w.pausedOnlyTurnOn} busyLabel={w.pausedOnlyTurningOn} busy={busy} disabled={busy} onPress={() => void turnOn()} testID="biz-paused-turn-on" />
        <Button variant="secondary" label={w.pausedOnlySettings} disabled={busy} onPress={() => router.push("/business/settings")} testID="biz-paused-only-settings" />
      </ScrollView>
    </View>
  );
}
