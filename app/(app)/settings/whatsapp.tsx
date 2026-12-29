import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import { Alert, Linking, View } from "react-native";

import { MessageCircle } from "@/components/settings/icons";
import { PageLoading, ReadProblem, SettingsPage, SwitchRow, useProblemToast, useSettingsLang } from "@/components/settings/parts";
import { clockLabel } from "@/components/settings/settings-logic";
import { clockOf } from "@/components/ui/date-time";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Text } from "@/components/ui/text";
import { useToast } from "@/components/ui/toast";
import { businessWords } from "@/lib/messages-native/business-copy";
import { homeCopy } from "@/lib/messages/copy";
import { settingsCopy } from "@/lib/messages/settings-copy";
import { settingsNativeCopy } from "@/lib/messages-native/settings-copy";
import { keys } from "@/lib/query/keys";
import { useMyBusiness } from "@/lib/queries/business";
import { useMe } from "@/lib/queries/me";
import { setConsent, startWhatsAppLink, unlinkWhatsApp, useWhatsAppLink } from "@/lib/queries/settings";
import { usePalette } from "@/theme/palette";

/** "8:15 pm", the time a waiting code stops working. */
const until = (iso: string) => clockLabel(clockOf(new Date(iso)));

/**
 * Logging by WhatsApp (the web's WhatsApp screen): agree, get a code, send it from the number you want to use, and it
 * links. While a code is waiting the page reads again every few seconds, so it turns to "linked" the moment the message
 * arrives. Only a number the person proves is theirs is ever linked. Until WhatsApp is set up on the server the page says
 * so plainly, with no button (the hub hides its row then too, as the web does).
 */
export default function WhatsApp() {
  const { colour } = usePalette();
  const lang = useSettingsLang();
  const t = settingsCopy(lang);
  const n = settingsNativeCopy(lang);
  const copy = homeCopy(lang);
  const status = useWhatsAppLink();
  const me = useMe();
  const business = useMyBusiness();
  const queryClient = useQueryClient();
  const toast = useToast();
  const failed = useProblemToast(lang);
  const [agreeing, setAgreeing] = useState(false);
  const [starting, setStarting] = useState(false);
  const [unlinking, setUnlinking] = useState(false);

  const say = (message: string) => toast.show({ message, aboveNav: false });
  const refresh = () => queryClient.invalidateQueries({ queryKey: keys.whatsapp });

  // Say so once when a waiting code turns into a linked number.
  const wasWaiting = useRef(false);
  useEffect(() => {
    const data = status.data;
    if (!data) return;
    if (wasWaiting.current && data.linked) toast.show({ message: t.whatsappLinkedToast, aboveNav: false });
    wasWaiting.current = !!data.pending;
  }, [status.data]); // eslint-disable-line react-hooks/exhaustive-deps

  async function agree(granted: boolean) {
    setAgreeing(true);
    try {
      await setConsent("WHATSAPP_MESSAGING", granted);
      await Promise.all([refresh(), queryClient.invalidateQueries({ queryKey: keys.consents })]);
    } catch (error) {
      failed(error);
    } finally {
      setAgreeing(false);
    }
  }

  async function link() {
    setStarting(true);
    try {
      await startWhatsAppLink();
      await refresh();
    } catch (error) {
      failed(error);
    } finally {
      setStarting(false);
    }
  }

  function askUnlink() {
    Alert.alert(n.whatsappUnlinkTitle, n.whatsappUnlinkBody, [
      { text: t.keepIt, style: "cancel" },
      { text: t.whatsappUnlink, style: "destructive", onPress: () => void unlink() },
    ]);
  }

  async function unlink() {
    setUnlinking(true);
    try {
      await unlinkWhatsApp();
      await refresh();
      say(t.whatsappUnlinkedToast);
    } catch (error) {
      failed(error);
    } finally {
      setUnlinking(false);
    }
  }

  const body = () => {
    if (status.isPending) return <PageLoading lang={lang} />;
    if (status.isError) return <ReadProblem error={status.error} lang={lang} onRetry={() => void status.refetch()} retrying={status.isFetching} />;
    const data = status.data;
    if (!data.available) {
      return (
        <View className="items-center rounded-pp-lg border border-dashed border-pp-outline-strong p-6" accessibilityLiveRegion="polite" testID="whatsapp-off">
          <Text variant="body-md" className="text-center text-pp-ink-muted">
            {t.whatsappOff}
          </Text>
        </View>
      );
    }
    const pending = !data.linked ? (data.pending ?? null) : null;
    const businessOnly = me.data?.useFor === "BUSINESS" && business.status === "on";
    return (
      <View className="gap-4">
        <Card variant="list">
          <SwitchRow title={t.whatsappAgreeTitle} hint={t.whatsappAgreeHint} value={data.consent} disabled={agreeing} onValueChange={(on) => void agree(on)} testID="whatsapp-consent" />
        </Card>

        {data.consent && !data.linked && !pending ? <Button icon={MessageCircle} label={t.whatsappLinkButton} busy={starting} onPress={() => void link()} testID="whatsapp-link" /> : null}

        {data.consent && pending ? (
          <Card className="gap-4" testID="whatsapp-code">
            <View>
              <Text variant="body-md" weight="semibold" className="text-pp-ink">
                {t.whatsappCodeTitle}
              </Text>
              <Text variant="body-sm" className="text-pp-ink-muted">
                {t.whatsappCodeHint}
              </Text>
            </View>
            <View className="items-center rounded-pp-lg bg-pp-sunken py-4">
              <Text variant="amount-hero" className="tracking-widest text-pp-ink" accessibilityLabel={pending.code.split("").join(" ")} selectable>
                {pending.code}
              </Text>
            </View>
            <Button icon={MessageCircle} label={t.whatsappOpen} onPress={() => void Linking.openURL(pending.openUrl).catch(() => undefined)} testID="whatsapp-open" />
            <Text variant="body-sm" className="text-center text-pp-ink-muted" accessibilityLiveRegion="polite">
              {t.whatsappWaiting} {t.whatsappCodeUntil(until(pending.expiresAt))}
            </Text>
            <Button variant="ghost" label={t.whatsappLinkButton} busy={starting} onPress={() => void link()} testID="whatsapp-new-code" />
          </Card>
        ) : null}

        {data.linked ? (
          <>
            <Card className="gap-3" testID="whatsapp-linked">
              <View className="flex-row items-center gap-2">
                <MessageCircle size={20} strokeWidth={1.75} color={colour("income")} />
                <Text variant="body-md" weight="semibold" className="flex-1 text-pp-ink">
                  {t.whatsappLinkedLine(data.phoneMasked ?? "")}
                </Text>
              </View>
              {businessOnly ? (
                <Text variant="body-md" className="text-pp-ink">
                  {businessWords(lang).ownWhatsAppNote}
                </Text>
              ) : null}
              <Text variant="label-md" className="text-pp-ink">
                {t.whatsappTryTitle}
              </Text>
              <View className="gap-2">
                {t.whatsappExamples.map((e) => (
                  <View key={e.say} className="flex-row flex-wrap items-baseline gap-x-2 rounded-pp-md bg-pp-sunken px-3 py-2.5">
                    <Text variant="body-md" weight="semibold" tabular className="text-pp-ink">
                      {e.say}
                    </Text>
                    <Text variant="body-sm" className="text-pp-ink-muted">
                      {e.means}
                    </Text>
                  </View>
                ))}
              </View>
              <Text variant="body-sm" className="text-pp-ink-muted">
                {t.whatsappUndoNote}
              </Text>
            </Card>
            <Button variant="ghost" className="border border-pp-outline-strong" label={t.whatsappUnlink} busyLabel={copy.saving} busy={unlinking} onPress={askUnlink} testID="whatsapp-unlink" />
          </>
        ) : null}
      </View>
    );
  };

  return (
    <SettingsPage title={t.whatsappTitle} lang={lang} testID="whatsapp-screen">
      <Text variant="body-md" className="mb-3 text-pp-ink-muted">
        {t.whatsappIntro}
      </Text>
      {body()}
    </SettingsPage>
  );
}
