import { useState, type ReactNode } from "react";
import { ScrollView, View } from "react-native";

import { visualFor } from "@/components/pp/category-tile";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Chip } from "@/components/ui/chip";
import { DateField } from "@/components/ui/date-field";
import { todayKey } from "@/components/ui/date-time";
import { Sheet } from "@/components/ui/sheet";
import { Text } from "@/components/ui/text";
import { homeCopy } from "@/lib/messages/copy";
import type { Lang } from "@/lib/messages/messages";
import { activityCopy } from "@/lib/messages-native/activity-copy";

import { NO_FILTERS, toggle, type Filters, type Period, type TypeFilter } from "./filters";
import { periodWords, shortDayLabel } from "./format";
import { Segmented } from "./segmented";

/**
 * More filters (P3-Filters): spent or received, the period, several categories, several channels. Picks are tried out
 * inside the sheet; "Show N entries" applies them (the number is worked out live) and "Clear all" starts again. The
 * search words are kept as they are. Closing the sheet without "Show" changes nothing.
 *
 * "Pick dates" (beside All time / Today / This week / This month) shows two days, From and To, each picked in Android's own
 * date dialog: today or earlier, and From never after To. Either can be left empty or cleared.
 */
export interface FiltersSheetProps {
  open: boolean;
  filters: Filters;
  categories: { id: string; name: string }[];
  channels: { id: string; name: string }[];
  /** how many entries a set of filters would show */
  countFor: (filters: Filters) => number;
  onApply: (filters: Filters) => void;
  onClose: () => void;
  lang?: Lang;
}

export function FiltersSheet({ open, onClose, lang = "EN", ...rest }: FiltersSheetProps) {
  return (
    <Sheet open={open} onClose={onClose} title={activityCopy(lang).moreFilters} lang={lang} testID="filters-sheet">
      {/* a fresh form each time it opens, from what is applied now */}
      {open ? <FiltersForm lang={lang} {...rest} /> : null}
    </Sheet>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <View className="gap-1.5">
      <Text variant="label-md" className="text-pp-ink-muted">
        {title}
      </Text>
      {children}
    </View>
  );
}

function FiltersForm({ filters, categories, channels, countFor, onApply, lang }: Omit<FiltersSheetProps, "open" | "onClose"> & { lang: Lang }) {
  const copy = homeCopy(lang);
  const words = activityCopy(lang);
  const [draft, setDraft] = useState<Filters>(filters);
  const count = countFor(draft);
  const periods = periodWords(copy);
  const today = todayKey();

  return (
    <ScrollView keyboardShouldPersistTaps="handled" contentContainerClassName="gap-4 pb-1">
      <Section title={words.showLabel}>
        <Segmented<TypeFilter>
          label={words.showLabel}
          value={draft.type}
          options={[
            ["ALL", copy.typeAll],
            ["EXPENSE", copy.spent],
            ["INCOME", copy.received],
          ]}
          onChange={(type) => setDraft((d) => ({ ...d, type }))}
          testID="filters-type"
        />
      </Section>

      <Section title={words.periodLabel}>
        <View className="flex-row flex-wrap gap-x-2 gap-y-3 py-1.5">
          {(["ALL", "TODAY", "WEEK", "MONTH"] as Exclude<Period, "DATES">[]).map((p) => (
            <Chip key={p} label={periods[p]} selected={draft.period === p} onPress={() => setDraft((d) => ({ ...d, period: p }))} testID={`filters-period-${p}`} />
          ))}
          <Chip label={words.pickDates} selected={draft.period === "DATES"} onPress={() => setDraft((d) => ({ ...d, period: "DATES" }))} testID="filters-period-DATES" />
        </View>
        {draft.period === "DATES" ? (
          <Card variant="list">
            <DateField
              label={words.datesFrom}
              value={draft.from ?? null}
              valueLabel={draft.from ? shortDayLabel(draft.from, words) : null}
              placeholder={words.pickDay}
              max={draft.to ?? today}
              onChange={(from) => setDraft((d) => ({ ...d, from }))}
              clear={{ label: words.dayClear, onPress: () => setDraft((d) => ({ ...d, from: null })) }}
              testID="filters-from"
            />
            <DateField
              label={words.datesTo}
              value={draft.to ?? null}
              valueLabel={draft.to ? shortDayLabel(draft.to, words) : null}
              placeholder={words.pickDay}
              min={draft.from ?? null}
              max={today}
              onChange={(to) => setDraft((d) => ({ ...d, to }))}
              clear={{ label: words.dayClear, onPress: () => setDraft((d) => ({ ...d, to: null })) }}
              divided
              testID="filters-to"
            />
          </Card>
        ) : null}
      </Section>

      {categories.length > 0 ? (
        <Section title={words.categoriesLabel}>
          <View className="flex-row flex-wrap gap-x-2 gap-y-3 py-1.5">
            {categories.map((c) => (
              <Chip
                key={c.id}
                label={c.name}
                icon={visualFor(c.id, "EXPENSE").icon}
                selected={draft.categoryIds.includes(c.id)}
                onPress={() => setDraft((d) => ({ ...d, categoryIds: toggle(d.categoryIds, c.id) }))}
                testID={`filters-category-${c.id}`}
              />
            ))}
          </View>
        </Section>
      ) : null}

      {channels.length > 0 ? (
        <Section title={words.channelsLabel}>
          <View className="flex-row flex-wrap gap-x-2 gap-y-3 py-1.5">
            {channels.map((a) => (
              <Chip key={a.id} label={a.name} selected={draft.accountIds.includes(a.id)} onPress={() => setDraft((d) => ({ ...d, accountIds: toggle(d.accountIds, a.id) }))} testID={`filters-channel-${a.id}`} />
            ))}
          </View>
        </Section>
      ) : null}

      <View className="flex-row gap-3">
        <View className="flex-1">
          <Button label={words.clearAll} variant="ghost" className="h-control border border-pp-outline" onPress={() => setDraft({ ...NO_FILTERS, query: draft.query })} testID="filters-clear" />
        </View>
        <View className="flex-1">
          <Button label={words.showEntries(count)} onPress={() => onApply(draft)} testID="filters-apply" />
        </View>
      </View>
    </ScrollView>
  );
}
