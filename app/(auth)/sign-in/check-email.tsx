import { router, useLocalSearchParams } from "expo-router";
import { useEffect, useState } from "react";
import { Pressable, View } from "react-native";

import { StageScreen } from "@/components/pp/stage-screen";
import { Notice } from "@/components/shell/notice";
import { Button } from "@/components/ui/button";
import { MailCheck } from "@/components/ui/icons";
import { Text } from "@/components/ui/text";
import { openEmailApp } from "@/lib/auth/email-app";
import { RESEND_SECONDS, sendEmailLink } from "@/lib/auth/sign-in";
import { signInCopy as copy } from "@/lib/messages/sign-in-copy";
import { authCopyEnglish as native } from "@/lib/messages-native/auth-copy";
import { paletteFor } from "@/theme/palette";

/** Drawn the same on light and dark phones (DESIGN.md: the first-run stage), so its colours are always the light ones. */
const STAGE = paletteFor("light");

type Problem = "linkNotSent" | "linkTooMany" | "noEmailApp";

/**
 * P1-CheckEmail. "Open email app" (the inbox), "Send it again" after a pause (the API allows 3 requests a minute from
 * one network and 5 an hour per address), and "Use a different email", which goes back with the address still typed.
 */
export default function CheckEmail() {
  const { colour } = STAGE;
  const { email = "" } = useLocalSearchParams<{ email?: string }>();
  const [wait, setWait] = useState(RESEND_SECONDS);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<Problem | null>(null);

  useEffect(() => {
    if (wait <= 0) return;
    const timer = setTimeout(() => setWait((s) => s - 1), 1000);
    return () => clearTimeout(timer);
  }, [wait]);

  async function resend() {
    setProblem(null);
    setBusy(true);
    try {
      const outcome = await sendEmailLink(email);
      if (outcome.ok) setWait(RESEND_SECONDS);
      else if (outcome.reason === "too-many") {
        setProblem("linkTooMany");
        setWait(RESEND_SECONDS);
      } else setProblem("linkNotSent");
    } finally {
      setBusy(false);
    }
  }

  async function inbox() {
    setProblem(null);
    if (!(await openEmailApp())) setProblem("noEmailApp");
  }

  const words: Record<Problem, string> = { linkNotSent: copy.linkNotSent, linkTooMany: copy.linkTooMany, noEmailApp: native.noEmailApp };

  return (
    <StageScreen>
      <View className="mt-10 h-[72px] w-[72px] items-center justify-center rounded-pp-xl border border-pp-ink-muted bg-pp-hero">
        <MailCheck size={32} strokeWidth={1.75} color={colour("brand-on-dark")} />
      </View>
      <Text variant="headline-lg" weight="extrabold" accessibilityRole="header" className="mt-6 text-pp-on-hero">
        {copy.sentTitle}
      </Text>
      <Text variant="body-lg" className="mt-3 text-pp-outline-strong" accessibilityLiveRegion="polite">
        {copy.sentBody(email)}
      </Text>
      <Text variant="body-sm" className="mt-3 text-pp-outline-strong">
        {copy.sentTip}
      </Text>

      {problem ? (
        <View className="mt-4">
          <Notice text={words[problem]} testID="check-email-problem" />
        </View>
      ) : null}

      <View className="mt-6 gap-3">
        <Button variant="stage-primary" label={native.openEmailApp} onPress={() => void inbox()} testID="check-email-open" />
        <Button
          variant="stage-secondary"
          label={wait > 0 ? copy.sendAgainIn(wait) : copy.sendAgain}
          busyLabel={copy.sending}
          busy={busy}
          disabled={wait > 0}
          onPress={() => void resend()}
          testID="check-email-resend"
        />
        <Pressable accessibilityRole="button" onPress={() => (router.canGoBack() ? router.back() : router.replace("/sign-in"))} className="min-h-touch items-center justify-center" testID="check-email-different">
          <Text variant="label-lg" className="text-pp-brand-on-dark">
            {copy.useAnotherEmail}
          </Text>
        </Pressable>
      </View>
    </StageScreen>
  );
}
