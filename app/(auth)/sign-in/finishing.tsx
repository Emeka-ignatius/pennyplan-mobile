import { useQueryClient } from "@tanstack/react-query";
import { useCallback, useEffect, useState } from "react";
import { View } from "react-native";

import { StageScreen } from "@/components/pp/stage-screen";
import { Notice } from "@/components/shell/notice";
import { Button } from "@/components/ui/button";
import { ShieldCheck } from "@/components/ui/icons";
import { Text } from "@/components/ui/text";
import { finishSignIn } from "@/lib/auth/sign-in";
import { homeCopyEnglish } from "@/lib/messages/copy";
import { friendlyError } from "@/lib/messages/messages";
import { authCopyEnglish as native } from "@/lib/messages-native/auth-copy";
import { paletteFor } from "@/theme/palette";

/** Drawn the same on light and dark phones (DESIGN.md: the first-run stage), so its colours are always the light ones. */
const STAGE = paletteFor("light");

/**
 * Signed in, but GET /v1/me has not answered yet (the sign-in happened with a weak signal). The token is already kept,
 * so nothing is lost: this only waits for a connection to learn whose diary it is.
 */
export default function Finishing() {
  const { colour } = STAGE;
  const queryClient = useQueryClient();
  const [state, setState] = useState<"working" | "offline" | "trouble">("working");

  const apply = useCallback((result: Awaited<ReturnType<typeof finishSignIn>>) => {
    if (result === "offline") setState("offline");
    else if (result === "unavailable") setState("trouble");
    // "done" or "expired": the gate moves on
  }, []);

  // The first try runs at once (the screen starts "working").
  useEffect(() => {
    void finishSignIn(queryClient).then(apply);
  }, [queryClient, apply]);

  const retry = () => {
    setState("working");
    void finishSignIn(queryClient).then(apply);
  };

  return (
    <StageScreen>
      <View className="mt-16">
        <ShieldCheck size={40} strokeWidth={1.75} color={colour("brand-on-dark")} />
      </View>
      <Text variant="headline-lg" weight="extrabold" accessibilityRole="header" className="mt-4 text-pp-on-hero">
        {native.finishingTitle}
      </Text>
      <Text variant="body-lg" className="mt-3 text-pp-outline-strong">
        {native.finishingBody}
      </Text>
      {state !== "working" ? (
        <View className="mt-4">
          <Notice text={state === "offline" ? native.finishingOffline : friendlyError({ status: 503, code: "SERVICE_UNAVAILABLE" }).body} />
        </View>
      ) : null}
      <Button className="mt-6" variant="stage-primary" label={homeCopyEnglish.tryAgain} busy={state === "working"} onPress={retry} />
    </StageScreen>
  );
}
