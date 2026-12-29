import { useQueryClient } from "@tanstack/react-query";
import { router, useLocalSearchParams } from "expo-router";
import { useEffect, useMemo, useRef } from "react";
import { Pressable, ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { useLang } from "@/components/activity/use-lang";
import { Button } from "@/components/ui/button";
import { CircleCheckBig, X } from "@/components/ui/icons";
import { Text } from "@/components/ui/text";
import { debtsNativeCopy, debtWords } from "@/lib/messages-native/debts-copy";
import { uiCopy } from "@/lib/messages-native/ui-copy";
import { formatNaira } from "@/lib/money";
import { celebrate, useDebts } from "@/lib/queries/debts";
import { keys } from "@/lib/query/keys";
import { usePalette } from "@/theme/palette";

import { groupDebts } from "./debt-view";
import { TrustLine } from "./parts";

/**
 * A debt cleared (P4-DebtCleared): a real win, said plainly and once. The debt remembers it was shown (`celebratedAt`, saved on the
 * phone and queued, so no other phone shows it again). It celebrates the habit of recording each payment, never "saving money".
 * When nothing is left open, it says so: every debt cleared. One calm screen, no animation that blocks.
 *
 * Address: `/debts/cleared?id=<debt id>`.
 */
export function ClearedScreen() {
  const { colour } = usePalette();
  const lang = useLang();
  const d = debtWords(lang);
  const n = debtsNativeCopy(lang);
  const insets = useSafeAreaInsets();
  const queryClient = useQueryClient();
  const { id = "" } = useLocalSearchParams<{ id: string }>();
  const debts = useDebts();
  const view = useMemo(() => debts.data?.find((v) => v.debt.id === id) ?? null, [debts.data, id]);
  const next = useMemo(() => (debts.data ? (groupDebts(debts.data).open[0] ?? null) : null), [debts.data]);

  // Saved once, the first time this debt's moment is on screen.
  const saved = useRef(false);
  useEffect(() => {
    if (saved.current || !view || view.debt.celebratedAt || view.figures.status !== "CLEARED") return;
    saved.current = true;
    void celebrate(view.debt.id)
      .then(() => queryClient.invalidateQueries({ queryKey: keys.derived }))
      .catch(() => undefined); // not saved: it may show once more, which is harmless
  }, [view, queryClient]);

  const toDebts = () => router.replace("/debts");

  return (
    <View className="flex-1 bg-pp-canvas" style={{ paddingTop: insets.top, paddingBottom: insets.bottom + 12 }} testID="debt-cleared">
      <View className="flex-row justify-end px-1">
        <Pressable onPress={toDebts} accessibilityRole="button" accessibilityLabel={uiCopy(lang).close} className="h-touch w-touch items-center justify-center rounded-pp-md active:bg-pp-sunken" testID="debt-cleared-close">
          <X size={24} strokeWidth={1.75} color={colour("ink")} />
        </Pressable>
      </View>
      <ScrollView className="flex-1" contentContainerClassName="flex-grow justify-center gap-5 px-6">
        {view ? (
          <View accessibilityRole="summary" accessibilityLiveRegion="polite" className="items-center gap-3">
            <View className="h-24 w-24 items-center justify-center rounded-full bg-pp-brand-container">
              <CircleCheckBig size={48} strokeWidth={1.75} color={colour("brand")} />
            </View>
            <Text variant="headline-lg" className="text-center">
              {n.clearedTitle(view.debt.personName)}
            </Text>
            <Text variant="title-md" className="text-center" tabular>
              {n.paidBack(formatNaira(view.figures.paidKobo))}
            </Text>
            <Text variant="body-md" className="text-center text-pp-ink-muted">
              {n.clearedHabit}
            </Text>
            <Text variant="body-md" weight="semibold" className="text-center text-pp-on-brand-container" tabular testID="debt-cleared-next">
              {next ? n.nextUp(formatNaira(next.figures.remainingKobo), next.debt.personName) : d.allCleared}
            </Text>
          </View>
        ) : null}
      </ScrollView>
      <View className="gap-2 px-4">
        <Button label={n.backToDebts} onPress={toDebts} testID="debt-cleared-back" />
        {view ? <Button label={n.seeHistory} variant="ghost" onPress={() => router.replace({ pathname: "/debts/[id]", params: { id: view.debt.id } })} testID="debt-cleared-history" /> : null}
        <TrustLine text={d.announcePrivate} />
      </View>
    </View>
  );
}
