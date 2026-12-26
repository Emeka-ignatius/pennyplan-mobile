import { Redirect } from "expo-router";

import { useGate } from "@/lib/auth/gate-context";

/**
 * `pennyplan://auth/callback`: where the API would send a browser after an email link (the link's `next`). The session
 * never travels in this link, so arriving here means the link opened in the browser instead of the app (App Links not
 * verified on this phone). Signed-out people go to sign-in with a plain line saying so.
 */
export default function AuthCallback() {
  const gate = useGate();
  if (gate === "signed-out" || gate === "expired") return <Redirect href={{ pathname: "/sign-in", params: { notice: "browser" } }} />;
  return <Redirect href="/" />;
}
