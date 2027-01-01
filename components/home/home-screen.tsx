import { useQueryClient } from "@tanstack/react-query";
import { router, useFocusEffect } from "expo-router";
import { useCallback, useEffect, useMemo, useRef, useState, type ComponentRef } from "react";
import { ScrollView, View } from "react-native";

import { dayKey } from "@/components/add/add-logic";
import { HomeTour } from "@/components/onboarding/home-tour";
import { noticeSent } from "@/components/add/save-entry";
import { useToast } from "@/components/ui/toast";
import { Text } from "@/components/ui/text";
import { usePhone } from "@/lib/auth/phone";
import { readClipboard } from "@/lib/capture/clipboard";
import { homeCopy } from "@/lib/lang/words";
import { captureCopy } from "@/lib/messages-native/capture-copy";
import { getDb } from "@/lib/offline-sync/runtime";
import { keys } from "@/lib/query/keys";
import { useAccountNames, useCategoryNames } from "@/lib/queries/lookups";
import { useBudgets, useHabits, useSafeToSpend } from "@/lib/queries/home-derived";
import { useMe } from "@/lib/queries/me";
import { refusedPersonal, useOnThisPhone } from "@/lib/queries/on-this-phone";
import { useKeptShare } from "@/lib/share/use-kept-share";
import { useScreenFocused } from "@/lib/widget/screen-focus";
import { useWidgetSnapshot } from "@/lib/widget/use-widget-snapshot";

import { dateLine } from "./entry-words";
import { useLang, useOnline, useTodayOnPhone } from "./hooks";
import { OfflineBanner } from "./offline-banner";
import { PennyBar } from "./penny-bar";
import { SafeToSpendCard } from "./safe-to-spend-card";
import { NeedsALook } from "./needs-a-look";
import { lastSave, notYetCounted, useSavedStore } from "./saved-store";
import { StreakCard } from "./streak-card";
import { TodayList } from "./today-list";

/**
 * Home (Main.dc.html, P2-Saved, P2-SavedOffline), personal mode. Top to bottom: the offline banner when there is no
 * signal, the date and greeting, the Safe-to-Spend Card, the Penny Bar, today's entries, the Coin Stack streak.
 *
 * Today's entries come from the diary on the phone, so a spend saved with no signal shows at once (with its cloud mark),
 * and the safe-to-spend figure drops by it before the server can count it. After a sync the derived numbers refresh.
 * The pieces are separate components taking props, so the business Home can reuse them.
 */
export function HomeScreen() {
  const lang = useLang();
  const copy = homeCopy(lang);
  const me = useMe();
  const phone = usePhone();
  const online = useOnline();
  const queryClient = useQueryClient();
  const toast = useToast();
  const safe = useSafeToSpend();
  const budgets = useBudgets();
  const habits = useHabits();
  const { nameOf } = useCategoryNames();
  const { nameOf: accountName } = useAccountNames();
  const [now, setNow] = useState(() => new Date());
  const today = useTodayOnPhone(dayKey(now));
  const onPhone = useOnThisPhone();
  const refused = useMemo(() => refusedPersonal(onPhone.data), [onPhone.data]);
  useSavedStore();
  const focused = useScreenFocused();

  /** The Penny Bar's Paste: the clipboard is read only now, on the tap. Words open Paste alert, to be checked before saving. */
  const pasteFromClipboard = async () => {
    const pasted = await readClipboard();
    if (pasted.kind === "text") return router.push({ pathname: "/add", params: { tab: "paste", text: pasted.text, from: "clipboard" } });
    toast.show({ message: pasted.kind === "empty" ? captureCopy(lang).pasteEmpty : copy.pasteBlocked });
  };

  // Back on Home (from quick add, Activity, the background): read the diary again, and move "today" on after midnight.
  useFocusEffect(
    useCallback(() => {
      setNow(new Date());
      void queryClient.invalidateQueries({ queryKey: keys.diary });
    }, [queryClient]),
  );

  // A sync ran (the header's mark changed): the diary may hold new entries, and the server's numbers may have moved.
  useEffect(() => {
    void queryClient.invalidateQueries({ queryKey: keys.diary });
    // Everything that could go has gone: "saved", or "check" with nothing waiting (a refused entry stays on the phone, but the rest reached the server).
    if (phone.sync === "saved" || (phone.sync === "check" && phone.pending === 0)) void queryClient.invalidateQueries({ queryKey: keys.derived });
  }, [phone.sync, phone.pending, queryClient]);

  // The diary was read again: anything quick add saved that the server now has says "saved" and is confirmed.
  useEffect(() => {
    if (!today.data) return;
    void getDb()
      .then((db) => noticeSent({ db, toast, queryClient, lang }))
      .catch(() => undefined);
  }, [today.data, toast, queryClient, lang]);

  // The "Was ₦… before this spend" line lasts as long as the save's toast; redraw when it ends.
  const justSaved = lastSave();
  useEffect(() => {
    if (!justSaved) return;
    const t = setTimeout(() => setNow(new Date()), 10_500);
    return () => clearTimeout(t);
  }, [justSaved]);

  const entries = today.data?.entries;
  const notCounted = entries ? notYetCounted(entries, safe.dataUpdatedAt) : 0;
  const saved = justSaved ? entries?.find((e) => e.id === justSaved && e.type === "EXPENSE") : undefined;
  const wasKobo = saved && safe.data?.leftTodayKobo != null ? Math.max(0, safe.data.leftTodayKobo - notCounted) + saved.amountKobo : null;
  const offline = online === false || phone.sync === "offline";
  const pending = Math.max(today.data?.pending ?? 0, phone.pending);
  // M8: the home-screen widget shows the figure Home shows (while Home is in front: the last Home opened wins); words shared while signed out open quick add now.
  useWidgetSnapshot({ safe: safe.data, updatedAt: safe.dataUpdatedAt, notCountedKobo: notCounted, lang, active: focused });
  useKeptShare();
  const openEntry = useCallback((id: string) => router.push({ pathname: "/activity", params: { entry: id } }), []);
  // "Fix it" opens the entry straight on its edit sheet (Activity's `?fix=1`).
  const fixEntry = useCallback((id: string) => router.push({ pathname: "/activity", params: { entry: id, fix: "1" } }), []);

  const pennyBarRef = useRef<ComponentRef<typeof View>>(null);

  return (
    <View className="flex-1 bg-pp-canvas">
      {offline ? <OfflineBanner pending={pending} lang={lang} /> : null}
      <ScrollView contentContainerClassName="gap-4 px-4 pb-8 pt-4" testID="home-scroll">
        <View>
          <Text variant="body-sm" className="text-pp-ink-muted">
            {dateLine(now)}
          </Text>
          <Text variant="headline-md" accessibilityRole="header" className="mt-0.5">
            {copy.hello(me.data?.name ?? null)}
          </Text>
        </View>

        <SafeToSpendCard safe={safe.data} budgets={budgets.data} loading={safe.isPending} notCountedKobo={notCounted} wasKobo={wasKobo} onOpenBudgets={() => router.navigate("/budgets")} onSetLimit={() => router.navigate({ pathname: "/budgets", params: { budget: "new" } })} lang={lang} />

        <View ref={pennyBarRef} collapsable={false}>
          <PennyBar onOpen={() => router.push("/add")} onSpeak={() => router.push({ pathname: "/add", params: { tab: "speak" } })} onPaste={() => void pasteFromClipboard()} lang={lang} />
        </View>

        {/* As on the web: entries the server could not take, after the Penny Bar and before today's list. */}
        <NeedsALook items={refused} onFix={fixEntry} lang={lang} />

        <TodayList entries={entries} loading={today.isPending} nameOf={nameOf} accountName={accountName} justAddedId={justSaved} onSeeAll={() => router.navigate("/activity")} onOpenEntry={openEntry} refusedIds={onPhone.data.refusedIds} lang={lang} now={now} />

        {habits.data ? <StreakCard days={habits.data.streak.current} checkedInToday={habits.data.checkedInToday} lang={lang} /> : null}


        <Text variant="body-sm" className="text-center text-pp-ink-subtle">
          {copy.trustLine}
        </Text>
      </ScrollView>
      {/* P1-HomeTour (components/onboarding): rings the Penny Bar once per person; draws nothing after. */}
      <HomeTour targetRef={pennyBarRef} />
    </View>
  );
}
