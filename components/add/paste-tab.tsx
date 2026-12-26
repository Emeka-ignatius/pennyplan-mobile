import { TextInput, View } from "react-native";

import { Text } from "@/components/ui/text";
import { homeCopy } from "@/lib/messages/copy";
import type { Lang } from "@/lib/messages/messages";
import { addCopy } from "@/lib/messages-native/add-copy";
import { colour } from "@/theme/colors";
import { FAMILY } from "@/theme/fonts";

import { MAX_CHARS } from "./add-logic";

/**
 * Paste alert (P2-AddPaste): a box for a bank alert or a message, read by the API and always shown on the Confirm Card
 * (SPEC 13.1 item 6). Android's own long-press Paste fills the box; a one-tap Paste button needs a clipboard module the
 * app does not have yet (see the report). Says what is kept from a bank message (SPEC 13.1 item 16).
 */
export function PasteTab({ text, onText, disabled, lang }: { text: string; onText: (t: string) => void; disabled: boolean; lang: Lang }) {
  const copy = homeCopy(lang);
  const words = addCopy(lang);
  return (
    <View className="mt-2.5">
      <Text variant="label-md" className="text-pp-ink">
        {words.pastedLabel}
      </Text>
      <View className="mt-2 rounded-pp-lg border border-pp-outline-strong bg-pp-surface px-3.5 py-2.5">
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
      <Text variant="body-sm" className="mt-1 text-pp-ink-subtle">
        {words.pasteHowTo}
      </Text>
      <Text variant="body-sm" className="mt-2 text-pp-ink-muted" testID="paste-keeps">
        {words.pasteKeeps}
      </Text>
    </View>
  );
}
