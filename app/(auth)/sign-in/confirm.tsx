import { useQueryClient } from "@tanstack/react-query";
import { router, useLocalSearchParams } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import { View } from "react-native";

import { StageScreen } from "@/components/pp/stage-screen";
import { Notice } from "@/components/shell/notice";
import { Button } from "@/components/ui/button";
import { ShieldCheck } from "@/components/ui/icons";
import { Text } from "@/components/ui/text";
import { openEmailLinkOnce } from "@/lib/auth/email-link";
import type { SignInOutcome } from "@/lib/auth/sign-in";
import { signInCopy as copy } from "@/lib/messages/sign-in-copy";
import { authCopyEnglish as native } from "@/lib/messages-native/auth-copy";
import { paletteFor } from "@/theme/palette";

/** Drawn the same on light and dark phones (DESIGN.md: the first-run stage), so its colours are always the light ones. */
const STAGE = paletteFor("light");

type State = "opening" | "expired" | "incomplete" | "offline" | "too-many" | "unavailable";

/**
 * The email link, opened in the app by Android App Links: `${WEB_URL}/sign-in/confirm?token=…`. "Almost there" while
 * the one-time token becomes a session (GET /v1/auth/magic-link/verify, `set-auth-token`). Unlike the web page there is
 * no extra tap: a mail scanner can follow the https link, but it can never open the app. When signed in, the gate
 * moves the person on by itself.
 */
export default function ConfirmLink() {
  const { colour } = STAGE;
  const queryClient = useQueryClient();
  const { token } = useLocalSearchParams<{ token?: string }>();
  const [state, setState] = useState<State>(token ? "opening" : "incomplete");

  const apply = useCallback((outcome: SignInOutcome) => {
    if (outcome.ok) return; // the gate moves on by itself
    if (outcome.reason === "expired") setState("expired");
    else if (outcome.reason === "offline") setState("offline");
    else if (outcome.reason === "too-many") setState("too-many");
    else if (outcome.reason === "unavailable") setState("unavailable");
    // "finishing": signed in; the gate shows the finishing screen
  }, []);

  // The first try runs as soon as the link opens the app (the screen starts "opening").
  useEffect(() => {
    if (token) void openEmailLinkOnce(token, queryClient).then(apply);
  }, [token, queryClient, apply]);

  const open = () => {
    if (!token) return;
    setState("opening");
    void openEmailLinkOnce(token, queryClient).then(apply);
  };

  const newLink = () => router.replace("/sign-in");
  const stopped = state === "expired" || state === "incomplete";
  const notice = state === "offline" ? native.offlineSignIn : state === "too-many" ? copy.linkTooMany : state === "unavailable" ? copy.linkNotSent : null;

  return (
    <StageScreen>
      <View className="mt-16">
        <ShieldCheck size={40} strokeWidth={1.75} color={colour("brand-on-dark")} />
      </View>
      {stopped ? (
        <>
          <Text variant="headline-lg" weight="extrabold" accessibilityRole="header" className="mt-4 text-pp-on-hero">
            {copy.linkExpired}
          </Text>
          {state === "incomplete" ? (
            <Text variant="body-lg" className="mt-3 text-pp-outline-strong">
              {copy.confirmIncomplete}
            </Text>
          ) : null}
          <Button className="mt-6" variant="stage-primary" label={copy.confirmNewLink} onPress={newLink} testID="confirm-new-link" />
        </>
      ) : (
        <>
          <Text variant="headline-lg" weight="extrabold" accessibilityRole="header" className="mt-4 text-pp-on-hero">
            {copy.confirmTitle}
          </Text>
          <Text variant="body-lg" className="mt-3 text-pp-outline-strong" accessibilityLiveRegion="polite">
            {state === "opening" ? copy.confirmOpening : copy.confirmBody}
          </Text>
          {notice ? (
            <View className="mt-4">
              <Notice text={notice} testID="confirm-problem" />
            </View>
          ) : null}
          <Button
            className="mt-6"
            variant="stage-primary"
            label={copy.confirmButton}
            busyLabel={copy.confirmOpening}
            busy={state === "opening"}
            onPress={open}
            testID="confirm-continue"
          />
        </>
      )}
    </StageScreen>
  );
}
