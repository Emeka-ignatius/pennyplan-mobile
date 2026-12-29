import { memo, type ReactNode } from "react";
import { Pressable, ScrollView, View } from "react-native";

import { visualFor } from "@/components/pp/category-tile";
import { Chip } from "@/components/ui/chip";
import { Text } from "@/components/ui/text";
import type { CategoryInfo } from "@/lib/queries/add-lists";

import type { EntryType } from "./add-logic";

/** The ways to add, in the order of DESIGN.md "Quick-add sheet" and P2-AddSpeak: Type · Speak · Receipt · Paste alert. */
export const ADD_WAYS = ["type", "speak", "receipt", "paste"] as const;
export type AddWay = (typeof ADD_WAYS)[number];

/** Spent / Received, the two 48 px buttons at the top of the sheet (expense first, DESIGN.md). */
export const TypeToggle = memo(function TypeToggle({
  value,
  onChange,
  labels,
  groupLabel,
  testIDPrefix = "add-type",
}: {
  value: EntryType;
  onChange: (t: EntryType) => void;
  labels: { spent: string; received: string };
  groupLabel: string;
  /** the edit sheet uses its own ("edit-type") */
  testIDPrefix?: string;
}) {
  const option = (t: EntryType, label: string) => {
    const on = value === t;
    return (
      <Pressable
        key={t}
        onPress={() => onChange(t)}
        accessibilityRole="radio"
        accessibilityState={{ selected: on }}
        accessibilityLabel={label}
        testID={`${testIDPrefix}-${t === "EXPENSE" ? "spent" : "received"}`}
        className={`h-touch flex-1 items-center justify-center rounded-pp-md ${on ? "bg-pp-navy dark:border dark:border-pp-ink-muted" : "border border-pp-outline-strong bg-pp-surface active:bg-pp-sunken"}`}
      >
        <Text variant="label-lg" className={on ? "text-pp-on-navy" : "text-pp-ink"}>
          {label}
        </Text>
      </Pressable>
    );
  };
  return (
    <View accessibilityRole="radiogroup" accessibilityLabel={groupLabel} className="mt-1 flex-row gap-2">
      {option("EXPENSE", labels.spent)}
      {option("INCOME", labels.received)}
    </View>
  );
});

/** The large segmented buttons for how to add (DESIGN.md): the chosen one is white on the sunken track. */
export const HowTabs = memo(function HowTabs({ value, onChange, labels, groupLabel, disabled = false }: { value: AddWay; onChange: (w: AddWay) => void; labels: Record<AddWay, string>; groupLabel: string; disabled?: boolean }) {
  return (
    <View accessibilityRole="tablist" accessibilityLabel={groupLabel} className="mt-2 flex-row gap-0.5 rounded-pp-lg bg-pp-sunken p-1">
      {ADD_WAYS.map((w) => {
        const on = value === w;
        return (
          <Pressable
            key={w}
            onPress={() => onChange(w)}
            disabled={disabled}
            accessibilityRole="tab"
            accessibilityState={{ selected: on, disabled }}
            accessibilityLabel={labels[w]}
            testID={`add-how-${w}`}
            className={`h-touch grow items-center justify-center rounded-pp-md px-2 ${on ? "border border-pp-outline bg-pp-surface" : ""}`}
          >
            <Text variant="label-md" className={on ? "text-pp-ink" : "text-pp-ink-muted"} numberOfLines={1}>
              {labels[w]}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
});

/** One row of category chips (recent first). Tapping the chosen one again lets it go. */
export const CategoryChips = memo(function CategoryChips({ categories, type, selectedId, onPick, label, wrap = false }: { categories: CategoryInfo[]; type: EntryType; selectedId: string | null; onPick: (id: string | null) => void; label: string; wrap?: boolean }) {
  const chips = categories.map((c) => (
    <Chip key={c.id} label={c.name} icon={visualFor(c.id, type).icon} selected={c.id === selectedId} onPress={() => onPick(c.id === selectedId ? null : c.id)} testID={`add-cat-${c.id}`} />
  ));
  if (wrap) {
    return (
      <View accessibilityLabel={label} className="mt-2 flex-row flex-wrap gap-2">
        {chips}
      </View>
    );
  }
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} accessibilityLabel={label} className="-mr-5 mt-2" contentContainerClassName="gap-2 py-1.5 pr-5" keyboardShouldPersistTaps="handled">
      {chips}
    </ScrollView>
  );
});

/** The places money lives, as chips (labels only: PennyPlan never links a bank). */
export const ChannelChips = memo(function ChannelChips({ accounts, selectedId, onPick, label }: { accounts: { id: string; name: string }[]; selectedId: string | null; onPick: (id: string) => void; label: string }) {
  return (
    <View accessibilityLabel={label} className="mt-2 flex-row flex-wrap gap-2">
      {accounts.map((a) => (
        <Chip key={a.id} label={a.name} selected={a.id === selectedId} onPress={() => onPick(a.id)} testID={`add-channel-${a.id}`} />
      ))}
    </View>
  );
});

/** A calm note inside the sheet: amber for "check this", grey for information. Never red. */
export function SheetNote({ children, tone = "warning", testID }: { children: ReactNode; tone?: "warning" | "info"; testID?: string }) {
  return (
    <View accessibilityLiveRegion="polite" className={`mt-2 rounded-pp-md p-3 ${tone === "warning" ? "bg-pp-warning-container" : "bg-pp-sunken"}`} testID={testID}>
      {typeof children === "string" ? (
        <Text variant="body-sm" className="text-pp-ink">
          {children}
        </Text>
      ) : (
        children
      )}
    </View>
  );
}
