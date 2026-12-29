import { useQueryClient } from "@tanstack/react-query";
import { useState } from "react";

import { SystemScreen } from "@/components/shell/system-screen";
import { Button } from "@/components/ui/button";
import { TriangleAlert } from "@/components/ui/icons";
import { Text } from "@/components/ui/text";
import { clearOtherPersonsWork, usePhone } from "@/lib/auth/phone";
import { signOut } from "@/lib/auth/sign-out";
import { homeCopyEnglish as copy } from "@/lib/messages/copy";
import { getDb } from "@/lib/offline-sync/runtime";
import { usePalette } from "@/theme/palette";

/**
 * The fallback when the phone could not set another account's unsent work aside (`claimPhone` said "mismatch"). Nothing
 * is synced and nothing is cleared until the person chooses: "Sign out" keeps that work safe on the phone; "Clear and
 * start fresh" removes it for good (the number is on screen).
 */
export default function PhoneFallback() {
  const { colour } = usePalette();
  const queryClient = useQueryClient();
  const { otherUnsent } = usePhone();
  const [busy, setBusy] = useState<"out" | "clear" | null>(null);

  async function out() {
    setBusy("out");
    try {
      // The screen already said what stays on the phone, so no second question.
      await signOut({ db: await getDb(), confirmUnsent: async () => true, queryClient });
    } finally {
      setBusy(null);
    }
  }

  async function clear() {
    setBusy("clear");
    try {
      await clearOtherPersonsWork(await getDb());
    } finally {
      setBusy(null);
    }
  }

  return (
    <SystemScreen
      icon={<TriangleAlert size={40} strokeWidth={1.75} color={colour("warning")} />}
      title={copy.otherPersonTitle}
      body={copy.otherPersonBody(otherUnsent)}
      footer={
        <>
          <Button label={copy.otherPersonSignOut} busy={busy === "out"} disabled={busy === "clear"} onPress={() => void out()} testID="fallback-sign-out" />
          <Button variant="destructive-ghost" label={copy.otherPersonClear} busy={busy === "clear"} disabled={busy === "out"} onPress={() => void clear()} testID="fallback-clear" />
        </>
      }
    >
      <Text variant="body-sm" className="mt-4 text-center text-pp-ink-muted">
        {copy.otherPersonHelp}
      </Text>
    </SystemScreen>
  );
}
