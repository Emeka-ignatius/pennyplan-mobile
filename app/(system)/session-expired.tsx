import { router } from "expo-router";
import { useEffect, useState } from "react";
import { View } from "react-native";

import { EntryRow } from "@/components/pp/entry-row";
import { SystemScreen } from "@/components/shell/system-screen";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { CloudOff } from "@/components/ui/icons";
import { Text } from "@/components/ui/text";
import { useSession } from "@/lib/auth/session";
import { homeCopyEnglish } from "@/lib/messages/copy";
import { friendlyError } from "@/lib/messages/messages";
import { authCopyEnglish as native } from "@/lib/messages-native/auth-copy";
import type { LocalEntry } from "@/lib/offline-sync/db";
import { unsyncedCount, waitingEntries } from "@/lib/offline-sync/outbox";
import { getDb } from "@/lib/offline-sync/runtime";
import { useAccountNames, useCategoryNames } from "@/lib/queries/lookups";
import { usePalette } from "@/theme/palette";

/** How many waiting entries the card lists before "and N more" (P5-SessionExpired draws two). */
export const WAITING_SHOWN = 2;

/**
 * P5-SessionExpired: the API no longer accepts this phone's sign-in (a 401, or the sync said "needs-signin"). The
 * outbox is kept; the card shows the newest entries still waiting (read only), then one calm "Sign in" button. After
 * signing in, the sync starts again by itself. The cloud icon is ours (owner, 28 Dec 2026), not the artboard's mascot.
 */
export default function SessionExpired() {
  const { colour } = usePalette();
  const session = useSession();
  const email = session.status === "expired" ? session.email : null;
  const [waiting, setWaiting] = useState<{ count: number; shown: LocalEntry[] }>({ count: 0, shown: [] });
  const categories = useCategoryNames();
  const accounts = useAccountNames();

  useEffect(() => {
    let live = true;
    void getDb()
      .then(async (db) => ({ count: await unsyncedCount(db), shown: await waitingEntries(db, WAITING_SHOWN) }))
      .then((next) => live && setWaiting(next))
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, []);

  const words = friendlyError({ status: 401, code: "SESSION_EXPIRED" });
  const more = Math.max(0, waiting.count - waiting.shown.length);
  // Their own words lead, as on the artboard ("Keke to market"); then the category; then a plain "Spent" / "Received".
  const titleOf = (e: LocalEntry) => e.note?.trim() || e.counterparty?.trim() || categories.nameOf(e.categoryId) || (e.type === "INCOME" ? homeCopyEnglish.received : homeCopyEnglish.spent);

  return (
    <SystemScreen
      icon={<CloudOff size={40} strokeWidth={1.75} color={colour("warning")} />}
      title={words.title}
      body={native.expiredBody}
      footer={
        <>
          {email ? (
            <Text variant="body-sm" className="mb-3 text-center text-pp-ink-muted">
              {native.expiredUseEmail(email)}
            </Text>
          ) : null}
          <Button label={homeCopyEnglish.signInAgain} onPress={() => router.push("/sign-in")} testID="expired-sign-in" />
        </>
      }
    >
      {waiting.count > 0 ? (
        <Card variant="list" className="mt-5" testID="expired-waiting">
          <View className="px-3.5 pb-2 pt-4">
            <Text variant="label-md" weight="semibold" className="text-pp-ink-muted">
              {native.expiredWaitingTitle(waiting.count)}
            </Text>
          </View>
          {waiting.shown.map((e, i) => (
            <EntryRow
              key={e.id}
              id={e.id}
              title={titleOf(e)}
              channel={accounts.nameOf(e.accountId)}
              time=""
              amountKobo={e.amountKobo}
              type={e.type}
              categoryId={e.categoryId}
              showTile={!e.businessKind}
              pending
              divided={i > 0}
            />
          ))}
          {more > 0 ? (
            <View className="border-t border-pp-outline px-3.5 pb-3 pt-2.5">
              <Text variant="body-sm" className="text-pp-ink-subtle" testID="expired-more">
                {native.expiredMore(more)}
              </Text>
            </View>
          ) : null}
        </Card>
      ) : null}
    </SystemScreen>
  );
}
