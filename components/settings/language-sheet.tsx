import { useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Pressable, View } from "react-native";

import { Notice } from "@/components/shell/notice";
import { Check } from "@/components/ui/icons";
import { Sheet } from "@/components/ui/sheet";
import { Text } from "@/components/ui/text";
import { useToast } from "@/components/ui/toast";
import { homeCopy } from "@/lib/messages/copy";
import { friendlyError, type Lang } from "@/lib/messages/messages";
import { settingsCopy } from "@/lib/messages/settings-copy";
import { keys } from "@/lib/query/keys";
import { updateLanguage } from "@/lib/queries/settings";
import { usePalette } from "@/theme/palette";

/**
 * Language (P5-Settings row): English or Pidgin, the only two offered (spec 13.3). Saves at once with PATCH /v1/me and
 * refreshes the person, so every screen switches. While it saves, both choices wait; a problem stays in the sheet.
 */
export function LanguageSheet({ open, onClose, lang }: { open: boolean; onClose: () => void; lang: Lang }) {
  const { colour } = usePalette();
  const t = settingsCopy(lang);
  const toast = useToast();
  const queryClient = useQueryClient();
  const [saving, setSaving] = useState<Lang | null>(null);
  const [problem, setProblem] = useState<string | null>(null);

  async function choose(next: Lang) {
    if (saving) return;
    if (next === lang) return onClose();
    setSaving(next);
    setProblem(null);
    try {
      await updateLanguage(next);
      await queryClient.invalidateQueries({ queryKey: keys.me });
      toast.show({ message: settingsCopy(next).settingSaved });
      onClose();
    } catch (error) {
      const words = friendlyError(error, lang);
      setProblem(`${words.title}. ${words.body}`);
    } finally {
      setSaving(null);
    }
  }

  const options: [Lang, string][] = [
    ["EN", t.languageEN],
    ["PCM", t.languagePCM],
  ];

  return (
    <Sheet open={open} onClose={onClose} title={t.languageLabel} lang={lang} testID="language-sheet">
      <View className="gap-2 pb-2 pt-2">
        {options.map(([code, label]) => {
          const selected = code === lang;
          return (
            <Pressable
              key={code}
              onPress={() => void choose(code)}
              disabled={saving !== null}
              accessibilityRole="radio"
              accessibilityLabel={label}
              accessibilityState={{ selected, disabled: saving !== null, busy: saving === code }}
              className={`min-h-control flex-row items-center justify-between rounded-pp-md border px-4 ${selected ? "border-pp-brand bg-pp-brand-container dark:border-pp-selected-border dark:bg-pp-navy" : "border-pp-outline bg-pp-surface active:bg-pp-sunken"} ${saving !== null && saving !== code ? "opacity-40" : ""}`}
              testID={`language-${code}`}
            >
              <Text variant="label-lg" className={selected ? "text-pp-on-brand-container dark:text-pp-on-navy" : "text-pp-ink"}>
                {label}
              </Text>
              {saving === code ? (
                <Text variant="label-md" className="text-pp-ink-muted">
                  {homeCopy(lang).saving}
                </Text>
              ) : selected ? (
                <Check size={20} strokeWidth={2} color={colour("brand")} />
              ) : null}
            </Pressable>
          );
        })}
        {problem ? <Notice text={problem} testID="language-problem" /> : null}
      </View>
    </Sheet>
  );
}
