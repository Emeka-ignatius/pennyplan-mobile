import { useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Pressable, View } from "react-native";

import { deviceTourStore, type TourStore } from "@/components/onboarding/use-home-tour";
import { Button } from "@/components/ui/button";
import { Sheet } from "@/components/ui/sheet";
import { Text } from "@/components/ui/text";
import { signOut } from "@/lib/auth/sign-out";
import type { Lang } from "@/lib/messages/messages";
import { friendlyError } from "@/lib/messages/messages";
import { businessNativeCopy } from "@/lib/messages-native/business-copy";
import { unsyncedCount } from "@/lib/offline-sync/outbox";
import { getDb } from "@/lib/offline-sync/runtime";

/** After the next sign-in on this phone, open Settings › I run a business (whoever signs in: it only opens a settings page). */
export const OPEN_BUSINESS_SETTINGS_KEY = "pp-open-business-settings";

export function rememberOpenBusinessSettings(store: TourStore) {
  try {
    store.setItem(OPEN_BUSINESS_SETTINGS_KEY, "1");
  } catch {
    // not remembered: they can open it from Settings
  }
}

/** True once, then forgotten. Never throws. */
export function takeOpenBusinessSettings(store: TourStore): boolean {
  try {
    if (store.getItem(OPEN_BUSINESS_SETTINGS_KEY) !== "1") return false;
    store.removeItem(OPEN_BUSINESS_SETTINGS_KEY);
    return true;
  } catch {
    return false;
  }
}

/** The doors the sheet uses, replaceable in tests. */
export interface OtherAccountDeps {
  unsent: () => Promise<number>;
  signOut: () => Promise<unknown>;
  store: TourStore;
}

/**
 * "Already use PennyPlan for your own spending? Use that account instead" (B2-OtherAccount), under the use tiles on setup screen 1
 * when "My business" is picked. The phone cannot see the person's other account, so only they can say. It signs this new account
 * out (nothing is deleted: the artboard's "we'll remove it" is an owner question, see the report) and, after the next sign-in, opens
 * Settings › I run a business so the business is added to the account they already use. If this phone still has entries waiting to
 * send, it stays signed in and says so.
 */
export function OtherAccountLink({ lang, deps }: { lang: Lang; deps?: Partial<OtherAccountDeps> }) {
  const queryClient = useQueryClient();
  const w = businessNativeCopy(lang);
  const [open, setOpen] = useState(false);
  const [going, setGoing] = useState(false);
  const [note, setNote] = useState<string | null>(null);

  async function go() {
    if (going) return;
    setGoing(true);
    setNote(null);
    try {
      const db = await getDb();
      const d: OtherAccountDeps = {
        unsent: () => unsyncedCount(db),
        signOut: () => signOut({ db, confirmUnsent: async () => false, queryClient }),
        store: deviceTourStore,
        ...deps,
      };
      if ((await d.unsent()) > 0) {
        setNote(w.otherNotEmpty);
        return;
      }
      rememberOpenBusinessSettings(d.store);
      await d.signOut(); // the gate moves to sign-in by itself
    } catch (error) {
      const words = friendlyError(error, lang);
      setNote(`${words.title}. ${words.body}`);
    } finally {
      setGoing(false);
    }
  }

  return (
    <>
      {/* The whole line is the link, so it is a full 48 px target (a link inside a sentence would be too small to tap). */}
      <Pressable onPress={() => setOpen(true)} accessibilityRole="link" accessibilityLabel={`${w.otherLead}${w.otherLink}`} className="mt-2 min-h-touch justify-center active:opacity-80" testID="setup-other-account">
        <Text variant="body-sm" className="text-pp-outline-strong">
          {w.otherLead}
          <Text variant="body-sm" weight="semibold" className="text-pp-brand-on-dark underline">
            {w.otherLink}
          </Text>
          {w.otherTail}
        </Text>
      </Pressable>
      <Sheet open={open} onClose={() => !going && setOpen(false)} title={w.otherTitle} lang={lang} testID="other-account-sheet">
        <View className="gap-3">
          <Text variant="body-md">{w.otherBody}</Text>
          <Text variant="body-md" className="text-pp-ink-muted">
            {w.otherAfter}
          </Text>
          <Text variant="body-sm" className="text-pp-ink-muted">
            {w.otherCantSee}
          </Text>
          {note ? (
            <Text variant="body-sm" className="text-pp-ink" accessibilityLiveRegion="polite" testID="other-account-note">
              {note}
            </Text>
          ) : null}
          <Button label={w.otherGo} busyLabel={w.otherGoing} busy={going} onPress={() => void go()} testID="other-account-go" />
          <Button variant="ghost" label={w.otherStay} disabled={going} onPress={() => setOpen(false)} testID="other-account-stay" />
        </View>
      </Sheet>
    </>
  );
}
