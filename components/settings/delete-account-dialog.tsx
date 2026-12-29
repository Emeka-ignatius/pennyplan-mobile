import { useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { KeyboardAvoidingView, Modal, Pressable, ScrollView, StyleSheet, View } from "react-native";

import { Notice } from "@/components/shell/notice";
import { Button } from "@/components/ui/button";
import { CircleCheckBig, Trash2, TriangleAlert, type LucideIcon } from "@/components/ui/icons";
import { Text } from "@/components/ui/text";
import { TextField } from "@/components/ui/text-field";
import { useToast } from "@/components/ui/toast";
import { usePhone } from "@/lib/auth/phone";
import { friendlyError, type Lang } from "@/lib/messages/messages";
import { settingsCopy } from "@/lib/messages/settings-copy";
import { settingsNativeCopy } from "@/lib/messages-native/settings-copy";
import { getDb } from "@/lib/offline-sync/runtime";
import { DELETE_PHRASE, phraseMatches } from "@/lib/queries/account";
import { type TokenColour } from "@/theme/colors";
import { usePalette } from "@/theme/palette";

import { deleteAccount } from "./delete-account";

function Line({ icon: Icon, tone, text, testID }: { icon: LucideIcon; tone: TokenColour; text: string; testID?: string }) {
  const { colour } = usePalette();
  return (
    <View className="flex-row gap-2.5" testID={testID}>
      <View className="pt-0.5">
        <Icon size={18} strokeWidth={1.75} color={colour(tone)} />
      </View>
      <Text variant="body-md" className="flex-1 text-pp-ink">
        {text}
      </Text>
    </View>
  );
}

/**
 * Delete your account? (P5-DeleteAccount; DESIGN.md: a centred dialog, the only place a red filled button appears).
 * It says what goes, how many entries have not reached the server and go too, and that bank and wallet money is never
 * touched. Nothing happens until DELETE MY ACCOUNT is typed exactly. While deleting, nothing can close it. A problem
 * (no signal) says so in plain words and keeps what was typed; nothing on the phone is cleared.
 */
export function DeleteAccountDialog({ open, onClose, onDownloadFirst, downloading, lang }: { open: boolean; onClose: () => void; onDownloadFirst: () => void; downloading: boolean; lang: Lang }) {
  const { colour } = usePalette();
  const t = settingsCopy(lang);
  const n = settingsNativeCopy(lang);
  const phone = usePhone();
  const toast = useToast();
  const queryClient = useQueryClient();
  const [typed, setTyped] = useState("");
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  const close = () => {
    if (busy) return;
    setTyped("");
    setProblem(null);
    onClose();
  };

  async function confirm() {
    if (!phraseMatches(typed) || busy) return;
    setBusy(true);
    setProblem(null);
    try {
      await deleteAccount({ db: await getDb(), queryClient });
      toast.show({ message: t.deleteDone, aboveNav: false });
    } catch (error) {
      const words = friendlyError(error, lang);
      setProblem(`${words.title}. ${words.body}`);
      setBusy(false);
    }
  }

  if (!open) return null;

  return (
    <Modal visible transparent animationType="none" statusBarTranslucent navigationBarTranslucent onRequestClose={close} testID="delete-dialog">
      <KeyboardAvoidingView behavior="padding" style={styles.fill}>
        <Pressable style={StyleSheet.absoluteFill} className="bg-pp-scrim" onPress={close} accessibilityRole="button" accessibilityLabel={t.deleteKeep} disabled={busy} testID="delete-scrim" />
        <View className="mx-4 max-h-full rounded-pp-xl bg-pp-surface shadow-pp-3" accessibilityViewIsModal accessibilityRole="alert">
          <ScrollView contentContainerClassName="p-6" keyboardShouldPersistTaps="handled">
            <View className="h-12 w-12 items-center justify-center rounded-full bg-pp-error-container">
              <Trash2 size={24} strokeWidth={1.75} color={colour("error")} />
            </View>
            <Text variant="headline-md" accessibilityRole="header" className="mt-3 text-pp-ink">
              {t.deleteDialogTitle}
            </Text>
            <Text variant="body-md" className="mt-2 text-pp-ink-muted">
              {t.deleteDialogBody}
            </Text>
            <View className="mt-3 gap-2">
              <Line icon={Trash2} tone="error" text={n.deleteGoes} />
              {phone.pending > 0 ? <Line icon={TriangleAlert} tone="warning" text={t.deleteWaiting(phone.pending)} testID="delete-unsent" /> : null}
              <Line icon={CircleCheckBig} tone="income" text={n.deleteMoneySafe} />
            </View>
            <Pressable onPress={onDownloadFirst} disabled={downloading || busy} accessibilityRole="button" accessibilityState={{ busy: downloading, disabled: downloading || busy }} className="min-h-touch justify-center" testID="delete-download-first">
              <Text variant="label-md" className={`text-pp-brand ${downloading ? "opacity-40" : ""}`}>
                {n.deleteCopyFirst}
              </Text>
            </Pressable>
            <TextField
              label={t.deleteTypeLabel(DELETE_PHRASE)}
              value={typed}
              onChangeText={setTyped}
              autoCapitalize="characters"
              autoCorrect={false}
              autoComplete="off"
              editable={!busy}
              testID="delete-phrase"
            />
            {problem ? (
              <View className="mt-3">
                <Notice text={problem} testID="delete-problem" />
              </View>
            ) : null}
            <View className="mt-4 gap-2">
              <Button variant="destructive" label={t.deleteButton} busyLabel={t.deleteBusy} busy={busy} disabled={!phraseMatches(typed)} onPress={() => void confirm()} testID="delete-confirm" />
              <Button variant="ghost" className="h-control border border-pp-outline-strong" label={t.deleteKeep} disabled={busy} onPress={close} testID="delete-keep" />
            </View>
          </ScrollView>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({ fill: { flex: 1, justifyContent: "center" } });
