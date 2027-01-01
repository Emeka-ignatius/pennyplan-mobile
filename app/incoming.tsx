import { useQueryClient } from "@tanstack/react-query";
import { router } from "expo-router";
import { useEffect, useRef, useState } from "react";

import { useAppSide } from "@/components/business/use-app-side";
import { SplashView } from "@/components/shell/splash-view";
import { useToast } from "@/components/ui/toast";
import { useGate } from "@/lib/auth/gate-context";
import { langOf } from "@/lib/lang";
import { useMe } from "@/lib/queries/me";
import { shareCopy } from "@/lib/messages-native/share-copy";
import { keys } from "@/lib/query/keys";
import { hrefForSide, hubStep, type HubHref } from "@/lib/share/incoming";

/** How long a widget tap waits for the person's sides before going to the gate's home instead. */
const SIDE_WAIT_MS = 4000;

// One tick later, like GateRedirect: the root stack may still be swapping its allowed routes. Not cleared on unmount:
// the step is taken, and going is the only way the words reach quick add.
const go = (href: HubHref) => void setTimeout(() => router.replace(href as never), 0);

/**
 * `/incoming` (M8): where a share into PennyPlan or a widget tap lands (app/+native-intent.tsx). Always reachable, so
 * the link is never lost while the app works out who is signed in. It waits for the gate, then goes once
 * (lib/share/incoming.ts `hubStep`): quick add on Paste alert with the shared words, the tapped screen, or "/" with a
 * calm line when the words are kept for after sign-in or setup. The splash stays drawn meanwhile, so nothing flashes.
 *
 * A widget tap that opens an add screen is matched to the sides the person has first (`hrefForSide`): a business-only
 * person never lands on the personal quick add, and someone without a business never on the business Add sheet.
 */
export default function Incoming() {
  const gate = useGate();
  const toast = useToast();
  const queryClient = useQueryClient();
  const done = useRef(false);
  const [sided, setSided] = useState<Exclude<HubHref, string> | null>(null);

  useEffect(() => {
    if (done.current) return;
    const step = hubStep(gate);
    if (step.kind === "wait") return;
    done.current = true;
    const me = queryClient.getQueryData<{ language?: string | null }>(keys.me);
    if (step.say) toast.show({ message: shareCopy(langOf(me?.language))[step.say], aboveNav: false });
    const href = step.href;
    if (gate === "app" && typeof href !== "string" && (href.pathname === "/add" || href.pathname === "/business/add") && !href.params?.text) {
      setTimeout(() => setSided(href), 0); // the sides are worked out by SideGo, mounted only now
    } else go(href);
  }, [gate, toast, queryClient]);

  return (
    <>
      <SplashView />
      {sided ? <SideGo href={sided} onGo={go} /> : null}
    </>
  );
}

/** Mounted only once the person is in the app and a widget tap opens an add screen: works out their sides, then goes once. */
function SideGo({ href, onGo }: { href: Exclude<HubHref, string>; onGo: (href: HubHref) => void }) {
  const { side, my } = useAppSide();
  const me = useMe();
  // who they are (business-only or not) is known, or can't be asked now (no signal: the phone's memory answers, as the tabs do)
  const meKnown = !me.isPending || me.fetchStatus !== "fetching";
  const gone = useRef(false);
  const [late, setLate] = useState(false);

  useEffect(() => {
    const t = setTimeout(() => setLate(true), SIDE_WAIT_MS);
    return () => clearTimeout(t);
  }, []);

  useEffect(() => {
    if (gone.current) return;
    const next = meKnown ? hrefForSide(href, { side, business: my.status }) : "wait";
    if (next === "wait" && !late) return;
    gone.current = true;
    onGo(next === "wait" ? "/" : next);
  }, [href, side, my.status, meKnown, late, onGo]);

  return null;
}
