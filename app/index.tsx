import { usePathname } from "expo-router";

import { GateRedirect } from "@/components/shell/gate-redirect";
import { SplashView } from "@/components/shell/splash-view";
import { GATE_HOME } from "@/lib/auth/gate";
import { useGate } from "@/lib/auth/gate-context";
import { useSplashIntro } from "@/lib/shell/use-splash-intro";

/**
 * "/": the hub. Shows the splash while the app reads who is signed in, then sends the person where the gate says
 * (lib/auth/gate.ts `GATE_HOME`). Expo Router also lands here whenever the route on screen stops being allowed (signed
 * in, signed out, session ended, update required). The dev gallery is at /dev/gallery in development builds.
 *
 * On a cold start from the launcher the splash plays its short intro first; the app moves on when BOTH the intro is
 * done (or tapped away) and the gate is ready. A link that opened the app never waits for it (lib/shell/intro.ts).
 * "/" only sends the person on while it is the screen showing, so a link that arrived meanwhile is never replaced.
 */
export default function Index() {
  const href = GATE_HOME[useGate()];
  const pathname = usePathname();
  const intro = useSplashIntro(pathname);
  // The splash stays drawn underneath while the redirect happens, so nothing flashes.
  return (
    <>
      <SplashView play={intro.play} onSkip={intro.skip} />
      {href && intro.done && pathname === "/" ? <GateRedirect href={href} /> : null}
    </>
  );
}
