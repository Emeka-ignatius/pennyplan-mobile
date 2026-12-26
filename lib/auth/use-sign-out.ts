import { useQueryClient } from "@tanstack/react-query";
import { useCallback, useState } from "react";
import { Alert } from "react-native";

import type { Lang } from "@/lib/messages/messages";
import { authCopy } from "@/lib/messages-native/auth-copy";
import { getDb } from "@/lib/offline-sync/runtime";

import { signOut, type SignOutResult } from "./sign-out";

/** The plain confirm Android shows when changes have not reached the server yet (spec 13.2). Resolves true to sign out. */
export function askBeforeSignOut(unsent: number, lang: Lang = "EN"): Promise<boolean> {
  const copy = authCopy(lang);
  return new Promise((resolve) => {
    Alert.alert(
      copy.signOutUnsentTitle,
      copy.signOutUnsentBody(unsent),
      [
        { text: copy.signOutStay, style: "cancel", onPress: () => resolve(false) },
        { text: copy.signOutConfirm, onPress: () => resolve(true) },
      ],
      { cancelable: true, onDismiss: () => resolve(false) },
    );
  });
}

/**
 * For the Settings screen: `const { signOut, busy } = useSignOut(lang)`, then `<Button busy={busy} onPress={signOut} />`.
 * Pass `confirm` to use your own dialog instead of the Android one. When it resolves "signed-out", the router has
 * already moved to sign-in.
 */
export function useSignOut(lang: Lang = "EN", confirm?: (unsent: number) => Promise<boolean>) {
  const queryClient = useQueryClient();
  const [busy, setBusy] = useState(false);
  const run = useCallback(async (): Promise<SignOutResult> => {
    setBusy(true);
    try {
      return await signOut({ db: await getDb(), confirmUnsent: confirm ?? ((n) => askBeforeSignOut(n, lang)), queryClient });
    } finally {
      setBusy(false);
    }
  }, [confirm, lang, queryClient]);
  return { signOut: run, busy };
}
