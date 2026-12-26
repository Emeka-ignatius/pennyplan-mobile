import { GateRedirect } from "@/components/shell/gate-redirect";
import { SplashView } from "@/components/shell/splash-view";
import { GATE_HOME } from "@/lib/auth/gate";
import { useGate } from "@/lib/auth/gate-context";

/**
 * "/": the hub. Shows the splash while the app reads who is signed in, then sends the person where the gate says
 * (lib/auth/gate.ts `GATE_HOME`). Expo Router also lands here whenever the route on screen stops being allowed (signed
 * in, signed out, session ended, update required). The dev gallery is at /dev/gallery in development builds.
 */
export default function Index() {
  const href = GATE_HOME[useGate()];
  // The splash stays drawn underneath while the redirect happens, so nothing flashes.
  return (
    <>
      <SplashView />
      {href ? <GateRedirect href={href} /> : null}
    </>
  );
}
