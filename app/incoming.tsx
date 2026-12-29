import { useQueryClient } from "@tanstack/react-query";
import { router } from "expo-router";
import { useEffect, useRef } from "react";

import { SplashView } from "@/components/shell/splash-view";
import { useToast } from "@/components/ui/toast";
import { useGate } from "@/lib/auth/gate-context";
import { langOf } from "@/lib/lang";
import { shareCopy } from "@/lib/messages-native/share-copy";
import { keys } from "@/lib/query/keys";
import { hubStep } from "@/lib/share/incoming";

/**
 * `/incoming` (M8): where a share into PennyPlan or a widget tap lands (app/+native-intent.tsx). Always reachable, so
 * the link is never lost while the app works out who is signed in. It waits for the gate, then goes once
 * (lib/share/incoming.ts `hubStep`): quick add on Paste alert with the shared words, the tapped screen, or "/" with a
 * calm line when the words are kept for after sign-in or setup. The splash stays drawn meanwhile, so nothing flashes.
 */
export default function Incoming() {
  const gate = useGate();
  const toast = useToast();
  const queryClient = useQueryClient();
  const done = useRef(false);

  useEffect(() => {
    if (done.current) return;
    const step = hubStep(gate);
    if (step.kind === "wait") return;
    done.current = true;
    const me = queryClient.getQueryData<{ language?: string | null }>(keys.me);
    if (step.say) toast.show({ message: shareCopy(langOf(me?.language))[step.say], aboveNav: false });
    // One tick later, like GateRedirect: the root stack may still be swapping its allowed routes. Not cleared on
    // unmount: the step is taken, and going is the only way the words reach quick add.
    setTimeout(() => router.replace(step.href as never), 0);
  }, [gate, toast, queryClient]);

  return <SplashView />;
}
