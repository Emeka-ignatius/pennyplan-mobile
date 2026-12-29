import { useState } from "react";
import { TextInput, View } from "react-native";

import { Button } from "@/components/ui/button";
import { ClipboardPaste } from "@/components/ui/icons";
import { Text } from "@/components/ui/text";
import { readClipboard } from "@/lib/capture/clipboard";
import { homeCopy } from "@/lib/messages/copy";
import type { Lang } from "@/lib/messages/messages";
import { addCopy } from "@/lib/messages-native/add-copy";
import { captureCopy } from "@/lib/messages-native/capture-copy";
import { usePalette } from "@/theme/palette";
import { FAMILY } from "@/theme/fonts";

import { MAX_CHARS } from "./add-logic";

/**
 * Paste alert (P2-AddPaste): a box for a bank alert or a message, read by the API and always shown on the Confirm Card
 * (SPEC 13.1 item 6). The one-tap Paste button fills the box from the clipboard (read only on that tap, never before);
 * Android's own long-press Paste works too. Says what is kept from a bank message (SPEC 13.1 item 16).
 */
export function PasteTab({ text, onText, disabled, lang }: { text: string; onText: (t: string) => void; disabled: boolean; lang: Lang }) {
  const { colour } = usePalette();
  const copy = homeCopy(lang);
  const words = addCopy(lang);
  const [note, setNote] = useState<string | null>(null);
  const [pasting, setPasting] = useState(false);

  async function paste() {
    if (pasting) return;
    setNote(null);
    setPasting(true);
    const pasted = await readClipboard();
    setPasting(false);
    if (pasted.kind === "text") return onText(pasted.text.slice(0, MAX_CHARS));
    setNote(pasted.kind === "empty" ? captureCopy(lang).pasteEmpty : copy.pasteBlocked); // the box keeps what it had
  }

  return (
    <View className="mt-2.5">
      <Text variant="label-md" className="text-pp-ink">
        {words.pastedLabel}
      </Text>
      <View className="mt-2 rounded-pp-lg border border-pp-input-outline bg-pp-surface px-3.5 py-2.5">
        <TextInput
          value={text}
          onChangeText={(t) => onText(t.slice(0, MAX_CHARS))}
          multiline
          textAlignVertical="top"
          placeholder={copy.pastePlaceholder}
          placeholderTextColor={colour("ink-subtle")}
          accessibilityLabel={words.pastedLabel}
          accessibilityHint={words.pasteHowTo}
          maxLength={MAX_CHARS}
          autoCorrect={false}
          editable={!disabled}
          className="min-h-32 text-body-md"
          style={{ fontFamily: FAMILY.regular, color: colour("ink"), padding: 0 }}
          testID="add-paste-text"
        />
      </View>
      <Button label={copy.pasteLabel} icon={ClipboardPaste} variant="secondary" disabled={disabled} busy={pasting} onPress={() => void paste()} className="mt-2" testID="add-paste-button" />
      {note ? (
        <Text variant="body-sm" className="mt-1 text-pp-ink" accessibilityLiveRegion="polite" testID="add-paste-note">
          {note}
        </Text>
      ) : (
        <Text variant="body-sm" className="mt-1 text-pp-ink-subtle">
          {words.pasteHowTo}
        </Text>
      )}
      <Text variant="body-sm" className="mt-2 text-pp-ink-muted" testID="paste-keeps">
        {words.pasteKeeps}
      </Text>
    </View>
  );
}
