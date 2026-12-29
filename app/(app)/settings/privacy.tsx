import { useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Linking, Pressable, View } from "react-native";

import { DeleteAccountDialog } from "@/components/settings/delete-account-dialog";
import { FileDown } from "@/components/settings/icons";
import { PageLoading, ReadProblem, SectionTitle, SettingsPage, SwitchRow, useProblemToast, useSettingsLang } from "@/components/settings/parts";
import { Card } from "@/components/ui/card";
import { Trash2 } from "@/components/ui/icons";
import { ListRow } from "@/components/ui/list-row";
import { Text } from "@/components/ui/text";
import { useToast } from "@/components/ui/toast";
import { webUrl } from "@/lib/auth/config";
import { homeCopy } from "@/lib/messages/copy";
import { uiCopy } from "@/lib/messages-native/ui-copy";
import { settingsCopy } from "@/lib/messages/settings-copy";
import { settingsNativeCopy } from "@/lib/messages-native/settings-copy";
import { keys } from "@/lib/query/keys";
import { saveToPhone, type DownloadedFile } from "@/lib/query/download";
import { downloadEntriesCsv, downloadFullCopy } from "@/lib/queries/account";
import { setConsent, useConsents, type ConsentPurpose } from "@/lib/queries/settings";
import { usePalette } from "@/theme/palette";

const when = (iso: string | null) => (iso ? new Date(iso).toLocaleDateString("en-NG", { day: "numeric", month: "long", year: "numeric" }) : "");

type FileKind = "entries" | "all";

/**
 * Privacy and your data (P5-Privacy), as the web's privacy screen: the person's choices (AI, news) they can change,
 * what they agreed to and when (only agreements on record; never a bare "Not answered yet"), a copy of their data (entries as a spreadsheet, or everything), the terms and privacy
 * notice (Play asks for both in the app), and "Delete my account" (Play requires it; never cut).
 */
export default function Privacy() {
  const { colour } = usePalette();
  const lang = useSettingsLang();
  const t = settingsCopy(lang);
  const n = settingsNativeCopy(lang);
  const copy = homeCopy(lang);
  const ui = uiCopy(lang);
  const consents = useConsents();
  const queryClient = useQueryClient();
  const toast = useToast();
  const failed = useProblemToast(lang);
  const [shown, setShown] = useState<Partial<Record<ConsentPurpose, boolean>>>({});
  const [busyFile, setBusyFile] = useState<FileKind | null>(null);
  const [deleting, setDeleting] = useState(false);
  const site = webUrl();

  async function choose(purpose: ConsentPurpose, granted: boolean) {
    setShown((s) => ({ ...s, [purpose]: granted }));
    try {
      await setConsent(purpose, granted);
      await queryClient.invalidateQueries({ queryKey: keys.consents });
    } catch (error) {
      failed(error);
    } finally {
      setShown((s) => {
        const { [purpose]: _gone, ...rest } = s;
        return rest;
      });
    }
  }

  async function download(kind: FileKind) {
    if (busyFile) return;
    setBusyFile(kind);
    try {
      const file: DownloadedFile = await (kind === "entries" ? downloadEntriesCsv() : downloadFullCopy());
      toast.show({ message: n.downloadWhere, aboveNav: false });
      if ((await saveToPhone(file)) === "saved") toast.show({ message: t.downloadReady, aboveNav: false });
    } catch (error) {
      failed(error);
    } finally {
      setBusyFile(null);
    }
  }

  const fileRow = (kind: FileKind, title: string, hint: string) => (
    <Pressable
      onPress={() => void download(kind)}
      disabled={busyFile !== null}
      accessibilityRole="button"
      accessibilityLabel={busyFile === kind ? `${title}, ${ui.loading}` : `${title}, ${hint}`}
      accessibilityState={{ busy: busyFile === kind, disabled: busyFile !== null }}
      className={`min-h-14 flex-row items-center gap-3 py-2 pl-3.5 pr-3 active:bg-pp-sunken ${kind === "all" ? "border-t border-pp-outline" : ""}`}
      testID={`download-${kind}`}
    >
      <View className="h-10 w-10 items-center justify-center rounded-pp-md bg-pp-sunken">
        <FileDown size={22} strokeWidth={1.75} color={colour("ink-muted")} />
      </View>
      <View className="min-w-0 flex-1">
        <Text variant="body-md" weight="semibold" className="text-pp-ink">
          {title}
        </Text>
        <Text variant="body-sm" className="text-pp-ink-muted">
          {busyFile === kind ? ui.loading : hint}
        </Text>
      </View>
    </Pressable>
  );

  const body = () => {
    if (consents.isPending) return <PageLoading lang={lang} />;
    if (consents.isError) return <ReadProblem error={consents.error} lang={lang} onRetry={() => void consents.refetch()} retrying={consents.isFetching} />;
    const of = (purpose: ConsentPurpose) => consents.data.find((c) => c.purpose === purpose);
    const granted = (purpose: ConsentPurpose) => shown[purpose] ?? of(purpose)?.granted ?? false;
    // Only an agreement on record is shown, with its date. The shared "Not answered yet" line names nothing, and today
    // nothing records TERMS or PRIVACY (agreeing happens by continuing at sign-in), so it showed as two bare lines.
    const agreed = (c: ReturnType<typeof of>) => (c?.recorded && c.granted ? c : null);
    const terms = agreed(of("TERMS"));
    const privacy = agreed(of("PRIVACY"));
    return (
      <>
        <Card variant="list">
          <SwitchRow title={t.aiLabel} hint={t.aiHint} value={granted("AI_PROCESSING")} disabled={shown.AI_PROCESSING !== undefined} onValueChange={(on) => void choose("AI_PROCESSING", on)} testID="consent-ai" />
          <SwitchRow divided title={t.marketingLabel} hint={t.marketingHint} value={granted("MARKETING")} disabled={shown.MARKETING !== undefined} onValueChange={(on) => void choose("MARKETING", on)} testID="consent-marketing" />
          {terms || privacy ? (
            <View className="gap-1 border-t border-pp-outline px-3.5 py-3">
              {terms ? (
                <Text variant="body-sm" className="text-pp-ink-muted" testID="consent-terms">
                  {t.agreedTerms(when(terms.at))}
                </Text>
              ) : null}
              {privacy ? (
                <Text variant="body-sm" className="text-pp-ink-muted" testID="consent-privacy">
                  {t.agreedPrivacy(when(privacy.at))}
                </Text>
              ) : null}
            </View>
          ) : null}
        </Card>
      </>
    );
  };

  return (
    <SettingsPage title={t.privacyTitle} lang={lang} testID="privacy-screen">
      <SectionTitle text={t.choicesTitle} />
      {body()}

      <SectionTitle text={t.yourDataTitle} />
      <Card variant="list">
        {fileRow("entries", t.downloadEntries, t.downloadEntriesHint)}
        {fileRow("all", t.downloadAll, t.downloadAllHint)}
      </Card>

      {site ? (
        <Card variant="list" className="mt-3">
          <ListRow title={n.readTerms} onPress={() => void Linking.openURL(`${site}/terms`)} testID="privacy-terms" />
          <ListRow divided title={n.readPrivacy} onPress={() => void Linking.openURL(`${site}/privacy`)} testID="privacy-notice" />
        </Card>
      ) : null}

      <Card variant="list" className="mt-3">
        <ListRow destructive icon={Trash2} title={t.deleteTitle} subtitle={t.deleteHint} onPress={() => setDeleting(true)} testID="privacy-delete" />
      </Card>

      <Text variant="body-sm" className="mt-3 text-center text-pp-ink-muted">
        {copy.trustLine}
      </Text>

      <DeleteAccountDialog open={deleting} onClose={() => setDeleting(false)} onDownloadFirst={() => void download("entries")} downloading={busyFile !== null} lang={lang} />
    </SettingsPage>
  );
}
