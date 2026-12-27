import { useQueryClient } from "@tanstack/react-query";
import { useCallback, useEffect, useRef, useState } from "react";
import { View } from "react-native";

import { Button } from "@/components/ui/button";
import { Text } from "@/components/ui/text";
import { homeCopy } from "@/lib/messages/copy";
import type { Lang } from "@/lib/messages/messages";
import { captureCopy } from "@/lib/messages-native/capture-copy";
import { keys } from "@/lib/query/keys";
import { consentsQuery, setConsent } from "@/lib/queries/settings";

/**
 * Asks, once, before a recording or a photo is sent to be read (the web's `useAiConsent`, the same words). `ensure()`
 * resolves true at once when the person already agreed; otherwise the question shows in the sheet and it resolves with
 * their answer. The answer is kept on the server, so Settings › Privacy shows it and can change it. Render `card`.
 */
export function useAiConsent(lang: Lang) {
  const queryClient = useQueryClient();
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState(false);
  const resolver = useRef<((agreed: boolean) => void) | null>(null);

  const settle = useCallback((agreed: boolean) => {
    setAsking(false);
    resolver.current?.(agreed);
    resolver.current = null;
  }, []);
  // The sheet closed while asking: the wait ends as a "no", and nothing is sent.
  useEffect(() => () => settle(false), [settle]);

  const ensure = useCallback(async (): Promise<boolean> => {
    setProblem(false);
    try {
      const list = await queryClient.fetchQuery(consentsQuery);
      if (list.find((c) => c.purpose === "AI_PROCESSING")?.granted) return true;
    } catch {
      // can't tell (no answer): ask, rather than send without knowing
    }
    return new Promise<boolean>((resolve) => {
      resolver.current?.(false);
      resolver.current = resolve;
      setAsking(true);
    });
  }, [queryClient]);

  const allow = async () => {
    if (busy) return;
    setBusy(true);
    try {
      await setConsent("AI_PROCESSING", true);
      await queryClient.invalidateQueries({ queryKey: keys.consents });
      setBusy(false);
      settle(true);
    } catch {
      setBusy(false);
      setProblem(true);
      settle(false); // could not be recorded: nothing is sent
    }
  };

  const copy = homeCopy(lang);
  const card = asking ? (
    <View className="mt-3 w-full rounded-pp-lg border border-pp-outline bg-pp-surface p-4" accessibilityLiveRegion="polite" testID="ai-consent">
      <Text variant="title-md" className="text-pp-ink">
        {copy.consentTitle}
      </Text>
      <Text variant="body-md" className="mt-1 text-pp-ink-muted">
        {copy.consentBody}
      </Text>
      <Button label={copy.consentAllow} busy={busy} busyLabel={copy.consentAllow} onPress={() => void allow()} className="mt-3" testID="ai-consent-allow" />
      <Button label={copy.consentNotNow} variant="ghost" disabled={busy} onPress={() => settle(false)} className="mt-1" testID="ai-consent-not-now" />
    </View>
  ) : problem ? (
    <Text variant="body-sm" className="mt-2 text-pp-ink" accessibilityLiveRegion="polite" testID="ai-consent-problem">
      {captureCopy(lang).consentNotSaved}
    </Text>
  ) : null;

  return { ensure, card, asking };
}
