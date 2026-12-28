import { ScrollView, View } from "react-native";

import { Chip } from "@/components/ui/chip";
import { ListFilter } from "@/components/ui/icons";

import { pickedCount, toggle, type Filters, type Period } from "./filters";

/**
 * The chip row under the search box (Activity artboard): "Filters" opens the sheet, then the periods, the categories and
 * the channels used most. Chips toggle: a second tap takes the filter off. One horizontal scroller, so a 320 px phone
 * still fits.
 */
export interface FilterBarProps {
  filters: Filters;
  onChange: (next: Filters) => void;
  onOpenMore: () => void;
  periods: readonly (readonly [Exclude<Period, "ALL">, string])[];
  categories: { id: string; name: string }[];
  channels: { id: string; name: string }[];
  words: { filters: string; filtersCount: (n: number) => string; moreFilters: string; group: string };
}

function Divider() {
  return <View accessible={false} className="mx-0.5 h-6 w-px self-center bg-pp-outline" />;
}

/** A horizontal ScrollView in a flex-1 column grows to fill the height (React Native gives it flexGrow 1), which left big gaps above and below the chips. */
const NO_GROW = { flexGrow: 0 } as const;

export function FilterBar({ filters, onChange, onOpenMore, periods, categories, channels, words }: FilterBarProps) {
  const picked = pickedCount(filters);
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} style={NO_GROW} accessibilityLabel={words.group} contentContainerClassName="items-center gap-2 px-4 py-1.5" keyboardShouldPersistTaps="handled">
      <Chip label={picked > 0 ? words.filtersCount(picked) : words.filters} accessibilityLabel={words.moreFilters} icon={ListFilter} outlined onPress={onOpenMore} testID="filters-open" />
      {periods.map(([key, label]) => (
        <Chip key={key} label={label} selected={filters.period === key} onPress={() => onChange({ ...filters, period: filters.period === key ? "ALL" : key })} testID={`chip-period-${key}`} />
      ))}
      {categories.length > 0 ? <Divider /> : null}
      {categories.map((c) => (
        <Chip
          key={c.id}
          label={c.name}
          selected={filters.categoryIds.includes(c.id)}
          onPress={() => onChange({ ...filters, categoryIds: toggle(filters.categoryIds, c.id) })}
          testID={`chip-category-${c.id}`}
        />
      ))}
      {channels.length > 0 ? <Divider /> : null}
      {channels.map((a) => (
        <Chip key={a.id} label={a.name} selected={filters.accountIds.includes(a.id)} onPress={() => onChange({ ...filters, accountIds: toggle(filters.accountIds, a.id) })} testID={`chip-channel-${a.id}`} />
      ))}
    </ScrollView>
  );
}
