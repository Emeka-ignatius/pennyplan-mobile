import { useState } from "react";
import { Pressable, TextInput, View } from "react-native";

import { Search, X } from "@/components/ui/icons";
import { usePalette } from "@/theme/palette";
import { FAMILY } from "@/theme/fonts";

/**
 * The Activity search box (Activity and Search artboards): 48 px, sunken, a search icon, and a clear ✕ once something
 * is typed. The label is spoken, not shown (the placeholder says what to type). `TextField` always shows its label
 * above the box, so this is its own small control (a candidate for components/ui; reported to the lead).
 */
export interface SearchBoxProps {
  value: string;
  onChange: (text: string) => void;
  label: string;
  placeholder: string;
  clearLabel: string;
}

export function SearchBox({ value, onChange, label, placeholder, clearLabel }: SearchBoxProps) {
  const { colour } = usePalette();
  const [focused, setFocused] = useState(false);
  return (
    <View className={`h-touch flex-row items-center gap-2 rounded-pp-md bg-pp-sunken pl-3.5 ${focused ? "border-2 border-pp-navy dark:border-pp-brand" : "border border-pp-outline dark:border-pp-input-outline"} ${value ? "pr-0" : "pr-3.5"}`}>
      <Search size={20} strokeWidth={1.75} color={colour("ink-subtle")} />
      <TextInput
        value={value}
        onChangeText={onChange}
        accessibilityLabel={label}
        placeholder={placeholder}
        placeholderTextColor={colour("ink-subtle")}
        returnKeyType="search"
        autoCorrect={false}
        autoCapitalize="none"
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        className="min-w-0 flex-1 text-body-md"
        style={{ fontFamily: FAMILY.regular, color: colour("ink"), padding: 0 }}
        testID="activity-search"
      />
      {value ? (
        <Pressable accessibilityRole="button" accessibilityLabel={clearLabel} onPress={() => onChange("")} className="h-touch w-touch items-center justify-center rounded-pp-md active:bg-pp-outline" testID="activity-search-clear">
          <X size={20} strokeWidth={1.75} color={colour("ink-subtle")} />
        </Pressable>
      ) : null}
    </View>
  );
}
