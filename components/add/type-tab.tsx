import { useState } from "react";
import { TextInput, View } from "react-native";

import { AmountKeypad, KeypadBackspace } from "@/components/pp/amount-keypad";
import { visualFor } from "@/components/pp/category-tile";
import { Chip } from "@/components/ui/chip";
import { Sparkle } from "@/components/ui/icons";
import { homeCopy } from "@/lib/messages/copy";
import type { Lang } from "@/lib/messages/messages";
import { addCopy } from "@/lib/messages-native/add-copy";
import { formatNaira } from "@/lib/money";
import type { AccountInfo, CategoryInfo } from "@/lib/queries/add-lists";
import { usePalette } from "@/theme/palette";
import { FAMILY } from "@/theme/fonts";

import { MAX_CHARS, pressOnWords, readOnPhone, type EntryType, type When } from "./add-logic";
import { CategoryChips, ChannelChips } from "./parts";

export interface Pick {
  type: EntryType;
  /** the person (or a link) chose Spent or Received; the sheet's starting "Spent" is not a choice, so a reading may decide */
  typeTouched?: boolean;
  categoryId: string | null;
  accountId: string | null;
  when: When;
  whenTouched: boolean;
}

export interface TypeTabProps {
  text: string;
  onText: (text: string) => void;
  pick: Pick;
  onPick: (changes: Partial<Pick>) => void;
  /** the channel shown when none is picked: the one used last time */
  lastAccountId: string | null;
  recent: CategoryInfo[];
  all: CategoryInfo[];
  accounts: AccountInfo[];
  nameOf: (id: string | null) => string | null;
  disabled: boolean;
  lang: Lang;
}

/**
 * Type (P2-AddType, P2-Income): the Penny Bar inside the sheet, the chips of what was read, recent categories and the
 * amount keypad. The keypad edits the number at the end of the words, so "rice" + 4 5 0 0 reads "rice 4500"; the
 * system keyboard is there for words when the box is tapped. Nothing is saved until Save.
 */
export function TypeTab({ text, onText, pick, onPick, lastAccountId, recent, all, accounts, nameOf, disabled, lang }: TypeTabProps) {
  const { colour } = usePalette();
  const copy = homeCopy(lang);
  const words = addCopy(lang);
  const [focused, setFocused] = useState(false);
  const [showChannels, setShowChannels] = useState(false);
  const [showAllCategories, setShowAllCategories] = useState(false);
  const { amountKobo } = readOnPhone(text);
  const accountId = pick.accountId ?? lastAccountId;
  const accountName = accounts.find((a) => a.id === accountId)?.name ?? null;
  const categoryName = nameOf(pick.categoryId);
  const ofType = all.filter((c) => c.kind === pick.type);

  return (
    <View>
      <View className={`mt-2.5 min-h-14 flex-row items-center gap-2.5 rounded-pp-lg bg-pp-surface py-0.5 pl-3 pr-0.5 ${focused ? "border-2 border-pp-brand" : "border border-pp-input-outline"}`}>
        <Sparkle size={22} strokeWidth={1.75} color={colour("brand")} fill={colour("brand")} fillOpacity={0.2} />
        <TextInput
          value={text}
          onChangeText={(t) => onText(t.replace(/\s*[\r\n]+\s*/g, " ").slice(0, MAX_CHARS))}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          placeholder={copy.pennyExamples[0]}
          placeholderTextColor={colour("ink-subtle")}
          accessibilityLabel={copy.quickLabel}
          maxLength={MAX_CHARS}
          autoCorrect={false}
          autoCapitalize="none"
          editable={!disabled}
          returnKeyType="done"
          className="flex-1 text-body-lg"
          style={{ fontFamily: FAMILY.regular, color: colour("ink"), paddingVertical: 8 }}
          testID="add-text"
        />
        <KeypadBackspace onPress={(k) => onText(pressOnWords(text, k))} lang={lang} />
      </View>

      <View accessibilityLabel={words.whatWeRead} className="mt-2 flex-row flex-wrap gap-1.5">
        {amountKobo !== null ? <Chip label={formatNaira(amountKobo)} testID="read-amount" accessibilityLabel={`${words.whatWeRead}: ${formatNaira(amountKobo)}`} /> : null}
        <Chip
          label={categoryName ?? copy.noCategory}
          icon={pick.categoryId ? visualFor(pick.categoryId, pick.type).icon : undefined}
          onPress={() => setShowAllCategories((v) => !v)}
          accessibilityLabel={words.changeRow(copy.categoryLabel)}
          testID="read-category"
        />
        {accounts.length > 0 ? (
          <Chip label={accountName ?? words.noChannel} onPress={() => setShowChannels((v) => !v)} accessibilityLabel={words.changeRow(pick.type === "INCOME" ? words.receivedIn : words.paidWith)} testID="read-channel" />
        ) : null}
        <Chip
          label={pick.when === "yesterday" ? copy.dateYesterday : copy.dateToday}
          onPress={() => onPick({ when: pick.when === "yesterday" ? "today" : "yesterday", whenTouched: true })}
          accessibilityLabel={words.changeRow(copy.whenLabel)}
          testID="read-when"
        />
      </View>

      {showChannels ? (
        <ChannelChips
          accounts={accounts}
          selectedId={accountId}
          onPick={(id) => {
            onPick({ accountId: id });
            setShowChannels(false);
          }}
          label={pick.type === "INCOME" ? words.receivedIn : words.paidWith}
        />
      ) : null}

      <CategoryChips
        categories={showAllCategories ? ofType : recent}
        type={pick.type}
        selectedId={pick.categoryId}
        onPick={(id) => {
          onPick({ categoryId: id });
          setShowAllCategories(false);
        }}
        label={showAllCategories ? copy.chooseCategory : words.recentCategories}
        wrap={showAllCategories}
      />

      <AmountKeypad digits="" showAmount={false} onPress={(k) => onText(pressOnWords(text, k))} lang={lang} className="mt-2.5" />
    </View>
  );
}
