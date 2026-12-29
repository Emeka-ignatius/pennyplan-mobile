import { router } from "expo-router";
import { useState, type ReactNode } from "react";
import { View } from "react-native";

import { whenLabel } from "@/components/activity/format";
import { entryTitle } from "@/components/home/entry-words";
import { useOnline } from "@/components/home/hooks";
import { refusedReason } from "@/components/phone/refused";
import { EntryRow } from "@/components/pp/entry-row";
import { SectionTitle, SettingsPage, useSettingsLang } from "@/components/settings/parts";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { CircleCheckBig, CloudOff, RefreshCw, TriangleAlert, WifiOff } from "@/components/ui/icons";
import { Text } from "@/components/ui/text";
import { requestSync, usePhone } from "@/lib/auth/phone";
import { homeCopy } from "@/lib/messages/copy";
import { settingsCopy } from "@/lib/messages/settings-copy";
import { activityCopy } from "@/lib/messages-native/activity-copy";
import { phoneCopy } from "@/lib/messages-native/phone-copy";
import { formatNaira } from "@/lib/money";
import { useAccountNames, useCategoryNames } from "@/lib/queries/lookups";
import { useOnThisPhone, type PhoneItem } from "@/lib/queries/on-this-phone";
import { usePalette } from "@/theme/palette";

/**
 * On this phone (the web's Settings › On this phone): entries are saved here first, so logging works with no signal. Says
 * whether everything has been sent, lets the person send what is waiting, and lists what waits and what the server could not
 * take, each refused one with its reason in our own words. A personal entry opens on its edit sheet to be fixed; nothing here
 * can remove anything that has not been sent. (The web's "Install" card is for the browser only; the app is installed.)
 */
export default function OnThisPhone() {
  const { colour } = usePalette();
  const lang = useSettingsLang();
  const t = settingsCopy(lang);
  const copy = homeCopy(lang);
  const words = phoneCopy(lang);
  const activity = activityCopy(lang);
  const online = useOnline();
  const phone = usePhone();
  const { data } = useOnThisPhone();
  const { nameOf } = useCategoryNames();
  const { nameOf: accountName } = useAccountNames();
  const [sending, setSending] = useState(false);

  const refused = data.items.filter((i) => i.status === "rejected");
  const waiting = data.items.filter((i) => i.status === "pending");
  const offline = online === false || phone.sync === "offline";

  async function sendWaiting() {
    setSending(true);
    try {
      await requestSync(); // the same path as every save: one cycle at a time, nothing with no signal
    } finally {
      setSending(false);
    }
  }

  const fixable = (i: PhoneItem) => i.queue === "entry" && i.entry !== null && !i.entry.deleted && !i.entry.businessKind;
  const row = (i: PhoneItem, divided: boolean) => {
    const reason = i.status === "rejected" ? refusedReason(i, lang) : null;
    if (!i.entry) {
      return (
        <View key={`${i.queue}-${i.seq}`} className={`min-h-row justify-center gap-0.5 px-3.5 py-2.5 ${divided ? "border-t border-pp-outline" : ""}`} testID={`phone-item-${i.id}`}>
          <Text variant="body-md" weight="semibold">
            {words.debtChange}
          </Text>
          {reason ? (
            <Text variant="body-sm" className="text-pp-ink-muted">
              {reason}
            </Text>
          ) : null}
        </View>
      );
    }
    const e = i.entry;
    const { title, detail } = entryTitle(e, nameOf(e.categoryId), { spent: copy.spent, received: copy.received });
    return (
      <View key={`${i.queue}-${i.seq}`} className={divided ? "border-t border-pp-outline" : ""} testID={`phone-item-${i.id}`}>
        <EntryRow
          id={e.id}
          title={title}
          detail={detail}
          channel={accountName(e.accountId)}
          time={whenLabel(e.occurredAt, activity, copy.periodToday)}
          amountKobo={e.amountKobo}
          type={e.type}
          categoryId={e.categoryId}
          showTile={!e.businessKind}
          pending
          refused={i.status === "rejected"}
          onPress={fixable(i) ? (id) => router.push({ pathname: "/activity", params: { entry: id, fix: i.status === "rejected" ? "1" : undefined } }) : undefined}
          lang={lang}
        />
        {reason ? (
          <View className="gap-2 px-3.5 pb-3">
            <Text variant="body-sm" className="text-pp-ink" testID={`phone-reason-${i.id}`}>
              {reason}
            </Text>
            {fixable(i) ? <Button label={words.fixIt} accessibilityLabel={words.fixLabel(formatNaira(e.amountKobo))} variant="tonal" onPress={() => router.push({ pathname: "/activity", params: { entry: e.id, fix: "1" } })} testID={`phone-fix-${e.id}`} /> : null}
          </View>
        ) : null}
      </View>
    );
  };

  return (
    <SettingsPage title={t.phoneTitle} lang={lang} testID="phone-screen">
      <Text variant="body-md" className="mb-3 text-pp-ink-muted">
        {t.phoneIntro}
      </Text>

      <Card className="gap-3">
        <View accessibilityRole="summary" className="gap-3">
          <StatusLine icon={offline ? <WifiOff size={22} strokeWidth={1.75} color={colour("warning")} /> : <CircleCheckBig size={22} strokeWidth={1.75} color={colour("income")} />} text={offline ? t.phoneOffline : t.phoneOnline} />
          <StatusLine
            icon={waiting.length > 0 ? <CloudOff size={22} strokeWidth={1.75} color={colour("ink-subtle")} /> : <CircleCheckBig size={22} strokeWidth={1.75} color={colour("income")} />}
            text={waiting.length > 0 ? copy.waitingToSend(waiting.length) : copy.allSaved}
            testID="phone-waiting-line"
          />
          {refused.length > 0 ? <StatusLine icon={<TriangleAlert size={22} strokeWidth={1.75} color={colour("warning")} />} text={copy.needLook(refused.length)} testID="phone-refused-line" /> : null}
        </View>
        {waiting.length > 0 ? <Button label={words.sendWaiting} busyLabel={t.sendingNow} busy={sending} disabled={offline} icon={RefreshCw} onPress={() => void sendWaiting()} testID="phone-send-now" /> : null}
      </Card>

      {refused.length > 0 ? (
        <>
          <SectionTitle text={words.refusedTitle} />
          <Card variant="list" testID="phone-refused">
            <Text variant="body-sm" className="px-3.5 pt-3 text-pp-ink-muted">
              {words.keptIntro}
            </Text>
            {refused.map((i, n) => row(i, n > 0))}
          </Card>
        </>
      ) : null}

      {waiting.length > 0 ? (
        <>
          <SectionTitle text={words.waitingTitle} />
          <Card variant="list" testID="phone-waiting">
            {waiting.map((i, n) => row(i, n > 0))}
          </Card>
        </>
      ) : null}
    </SettingsPage>
  );
}

function StatusLine({ icon, text, testID }: { icon: ReactNode; text: string; testID?: string }) {
  return (
    <View className="flex-row items-center gap-3" testID={testID}>
      {icon}
      <Text variant="body-md" className="flex-1 text-pp-ink">
        {text}
      </Text>
    </View>
  );
}
