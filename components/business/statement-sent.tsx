import { router, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { Pressable, ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { useLang } from "@/components/home/hooks";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ChevronRight, CircleCheckBig } from "@/components/ui/icons";
import { Text } from "@/components/ui/text";
import { openEmailApp } from "@/lib/auth/email-app";
import { businessNativeCopy, businessWords } from "@/lib/messages-native/business-copy";
import { usePalette } from "@/theme/palette";

/**
 * "Your statement is on its way" (B2-StatementSent): where the PDF went (the address as the server masked it), the business, the
 * days and the profit in it, and the time. "Open email app" uses the sign-in flow's own opener; Back returns to the report.
 */
export function StatementSent() {
  const { colour } = usePalette();
  const lang = useLang();
  const b = businessWords(lang);
  const w = businessNativeCopy(lang);
  const insets = useSafeAreaInsets();
  const params = useLocalSearchParams<{ email?: string; days?: string; profit?: string; name?: string }>();
  const [at] = useState(() => new Date().toLocaleTimeString("en-NG", { hour: "numeric", minute: "2-digit" }));
  const back = () => (router.canGoBack() ? router.back() : router.replace("/business/report"));
  const rows: [string, string][] = [
    [w.sentBusiness, params.name ?? ""],
    [w.sentDays, params.days ?? ""],
    [w.sentProfit, params.profit ?? ""],
    [w.sentAt, w.sentToday(at)],
  ];

  return (
    <View className="flex-1 bg-pp-canvas" style={{ paddingTop: insets.top, paddingBottom: insets.bottom + 16 }} testID="statement-sent">
      <View className="h-14 flex-row items-center gap-1 border-b border-pp-outline bg-pp-surface px-1">
        <Pressable onPress={back} accessibilityRole="button" accessibilityLabel={w.backToReport} className="h-touch w-touch items-center justify-center rounded-full active:bg-pp-sunken">
          <View style={{ transform: [{ rotate: "180deg" }] }}>
            <ChevronRight size={22} strokeWidth={1.75} color={colour("ink")} />
          </View>
        </Pressable>
        <Text variant="title-md">{b.reportTitle}</Text>
      </View>
      <ScrollView contentContainerClassName="gap-4 px-4 pt-6">
        <View className="h-14 w-14 items-center justify-center rounded-full bg-pp-income-container" importantForAccessibility="no-hide-descendants">
          <CircleCheckBig size={28} strokeWidth={1.75} color={colour("income")} />
        </View>
        <Text variant="headline-md" accessibilityRole="header" accessibilityLiveRegion="polite">
          {w.sentTitle}
        </Text>
        <Text variant="body-md" className="text-pp-ink-muted" testID="statement-sent-body">
          {w.sentBody(params.name ?? "", params.email ?? "")}
        </Text>
        <Card className="py-1">
          {rows.map(([label, value], i) => (
            <View key={label} className={`flex-row justify-between gap-3 py-3 ${i ? "border-t border-pp-outline" : ""}`}>
              <Text variant="body-md" className="text-pp-ink-muted">
                {label}
              </Text>
              <Text variant="body-md" weight="semibold" tabular className="shrink text-right">
                {value}
              </Text>
            </View>
          ))}
        </Card>
        <Text variant="body-sm" className="text-pp-ink-muted">
          {w.sentLater}
        </Text>
      </ScrollView>
      <View className="gap-1 px-4">
        <Button label={w.openEmail} onPress={() => void openEmailApp()} testID="statement-open-email" />
        <Button variant="ghost" label={w.backToReport} onPress={back} testID="statement-back" />
      </View>
    </View>
  );
}
