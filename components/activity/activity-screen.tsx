import { useQueryClient } from "@tanstack/react-query";
import { router, useFocusEffect, useLocalSearchParams } from "expo-router";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Pressable, View } from "react-native";

import { refusedReason } from "@/components/phone/refused";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Mic } from "@/components/ui/icons";
import { SkeletonRows } from "@/components/ui/skeleton";
import { Text } from "@/components/ui/text";
import { useToast } from "@/components/ui/toast";
import { usePhone } from "@/lib/auth/phone";
import { homeCopy } from "@/lib/messages/copy";
import { activityCopy } from "@/lib/messages-native/activity-copy";
import type { LocalEntry } from "@/lib/offline-sync/db";
import type { EntryChanges } from "@/lib/offline-sync/outbox";
import { formatNaira } from "@/lib/money";
import { ACTIVITY_PAGE, saveEntryChange, useAccountNames, useActivityEntries, useCategoryNames, useLocalEntry } from "@/lib/queries/activity";
import { useOnThisPhone } from "@/lib/queries/on-this-phone";
import { keys } from "@/lib/query/keys";
import { usePalette } from "@/theme/palette";

import { EditEntrySheet } from "./edit-entry-sheet";
import { EntryDetailSheet } from "./entry-detail-sheet";
import { dayInWords, EntryList } from "./entry-list";
import { FilterBar } from "./filter-bar";
import { applyFilters, categoriesUsed, channelsUsed, datesOf, filtersFromParams, groupByDay, isFiltering, NO_FILTERS, pickedCount, summarise, type Filters, type Period } from "./filters";
import { FiltersSheet } from "./filters-sheet";
import { datesLabel, dayLabel, entryTitle, periodWords } from "./format";
import { SearchBox } from "./search-box";
import { useDeleteWithUndo } from "./use-delete-with-undo";
import { useLang } from "./use-lang";

/**
 * Activity (P3-Activity, -Search, -Filters, -EntryDetail, -EditEntry, -Deleted, -ActivityEmpty), personal entries only.
 * Everything is read from the phone's diary, so it works with no signal and an entry saved offline shows at once with
 * its calm "waiting to send" mark. Edits and deletes go through the outbox; a delete offers Undo.
 *
 * The list re-reads the diary when the tab comes into view, when the sync reports (the pending count or state moves),
 * and after every change made here (`invalidateQueries(keys.derived)`).
 *
 * Address: `/activity?period=WEEK&type=EXPENSE&category=cat_food` opens it filtered (links from Insights);
 * `?entry=<id>` opens one entry's sheet; `?entry=<id>&fix=1` opens it straight on its edit sheet (Home's "Fix it" for an entry the
 * server could not take). Such an entry has its own mark in the list and its reason on both sheets.
 */
type OpenSheet = { kind: "detail" | "edit"; id: string } | null;

const CHIP_LIMIT = 3;

export function ActivityScreen() {
  const { colour } = usePalette();
  const lang = useLang();
  const copy = homeCopy(lang);
  const words = activityCopy(lang);
  const toast = useToast();
  const queryClient = useQueryClient();
  const params = useLocalSearchParams<{ period?: string; type?: string; category?: string; q?: string; from?: string; to?: string; entry?: string; fix?: string }>();
  const phone = usePhone();

  const [limit, setLimit] = useState(ACTIVITY_PAGE);
  const entries = useActivityEntries("personal", limit);
  const categories = useCategoryNames();
  const channels = useAccountNames();
  const deleteWithUndo = useDeleteWithUndo(lang);

  const [filters, setFilters] = useState<Filters>(() => filtersFromParams(params));
  const sheetFor = (entry: string | undefined, fix: string | undefined): OpenSheet => (entry ? { kind: fix === "1" ? "edit" : "detail", id: entry } : null);
  const [sheet, setSheet] = useState<OpenSheet>(() => sheetFor(params.entry, params.fix));
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const opened = useLocalEntry(sheet?.id ?? null);
  const onPhone = useOnThisPhone();
  const refusal = sheet ? onPhone.data.items.find((i) => i.queue === "entry" && i.id === sheet.id && i.status === "rejected") : undefined;
  const needsLook = refusal ? refusedReason(refusal, lang) : null;

  // A link from Insights while Activity is already open brings its filters with it (worked out while drawing, not in an effect).
  const linkKey = [params.period, params.type, params.category, params.q, params.from, params.to].join("|");
  const [seenLink, setSeenLink] = useState(linkKey);
  if (linkKey !== seenLink) {
    setSeenLink(linkKey);
    if (linkKey !== "|||||") setFilters(filtersFromParams(params));
  }
  const entryKey = `${params.entry ?? ""}|${params.fix ?? ""}`;
  const [seenEntry, setSeenEntry] = useState(entryKey);
  if (entryKey !== seenEntry) {
    setSeenEntry(entryKey);
    if (params.entry) setSheet(sheetFor(params.entry, params.fix));
  }
  // An entry opened from a link that is no longer on the phone (deleted here or elsewhere) closes and says so, calmly.
  const [goneNotices, setGoneNotices] = useState(0);
  if (sheet && sheet.id === params.entry && opened.isSuccess && opened.data === null) {
    setSheet(null);
    setGoneNotices((n) => n + 1);
  }
  useEffect(() => {
    if (goneNotices > 0) toast.show({ message: words.entryGone });
  }, [goneNotices, toast, words.entryGone]);

  // Re-read the diary when the tab shows and whenever the sync reports.
  const { refetch } = entries;
  useFocusEffect(
    useCallback(() => {
      void refetch();
    }, [refetch]),
  );
  useEffect(() => {
    void refetch();
  }, [phone.pending, phone.sync, refetch]);

  const all = useMemo(() => entries.data ?? [], [entries.data]);
  const shown = useMemo(() => applyFilters(all, filters, categories.nameOf, channels.nameOf), [all, filters, categories.nameOf, channels.nameOf]);
  const totals = useMemo(() => summarise(shown), [shown]);
  const groups = useMemo(() => groupByDay(shown), [shown]);
  const periods = periodWords(copy);
  const named = (ids: string[], nameOf: (id: string) => string | null) => ids.map((id) => ({ id, name: nameOf(id) })).filter((x): x is { id: string; name: string } => x.name !== null);
  const usedCategories = useMemo(() => named(categoriesUsed(all), categories.nameOf), [all, categories.nameOf]);
  const usedChannels = useMemo(() => named(channelsUsed(all), channels.nameOf), [all, channels.nameOf]);

  const titleOf = (e: LocalEntry) => entryTitle(e, categories.nameOf(e.categoryId), words);
  const channelOf = (e: LocalEntry) => channels.nameOf(e.accountId);
  const openEntry = (id: string) => setSheet({ kind: "detail", id });

  const refresh = () => Promise.all([queryClient.invalidateQueries({ queryKey: keys.derived }), queryClient.invalidateQueries({ queryKey: keys.onThisPhone })]);

  async function saveEdit(id: string, changes: EntryChanges) {
    await saveEntryChange(id, changes); // throws: the edit sheet keeps what was typed
    setSheet(null);
    void refresh();
    toast.show({ message: copy.savedOnPhone });
  }

  async function removeOpened() {
    const entry = opened.data;
    if (!entry || deleting) return;
    setDeleting(true);
    try {
      if (await deleteWithUndo(entry, titleOf(entry))) setSheet(null);
    } finally {
      setDeleting(false);
    }
  }

  const query = filters.query.trim();
  const dates = datesOf(filters);
  const pickedNames = [
    filters.period === "DATES" ? (dates.from || dates.to ? datesLabel(dates, words) : null) : filters.period !== "ALL" ? periods[filters.period] : null,
    filters.type === "EXPENSE" ? copy.spent : filters.type === "INCOME" ? copy.received : null,
    ...filters.categoryIds.map((id) => categories.nameOf(id)),
    ...filters.accountIds.map((id) => channels.nameOf(id)),
  ].filter(Boolean) as string[];

  // ---- states before the list
  if (entries.isPending) {
    return (
      <View className="flex-1 bg-pp-canvas px-4 pt-3" testID="activity-loading">
        <Card variant="list">
          <SkeletonRows count={6} lang={lang} />
        </Card>
      </View>
    );
  }

  if (entries.isError) {
    return (
      <View className="flex-1 bg-pp-canvas px-4 pt-3" testID="activity-problem">
        <Card className="gap-2">
          <Text variant="title-md">{words.readProblemTitle}</Text>
          <Text variant="body-md" className="text-pp-ink-muted">
            {words.readProblemBody}
          </Text>
          <Button label={copy.tryAgain} variant="secondary" onPress={() => void refetch()} testID="activity-retry" />
        </Card>
      </View>
    );
  }

  if (all.length === 0) {
    return (
      <View className="flex-1 items-center justify-center gap-3 bg-pp-canvas px-8" testID="activity-empty">
        <Text variant="headline-md" className="text-center">
          {words.emptyTitle}
        </Text>
        <Text variant="body-md" className="text-center text-pp-ink-muted">
          {words.emptyBody}
        </Text>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={words.speakLabel}
          onPress={() => router.push({ pathname: "/add", params: { tab: "speak" } })}
          className="mt-3 h-[88px] w-[88px] items-center justify-center rounded-full bg-pp-brand-container active:bg-pp-sunken"
          testID="activity-speak"
        >
          <Mic size={36} strokeWidth={1.75} color={colour("on-brand-container")} />
        </Pressable>
        <Text variant="label-md" className="text-pp-on-brand-container">
          {words.tapAndSpeak}
        </Text>
        <Text variant="body-sm" className="mt-2 text-center text-pp-ink-subtle">
          {words.trustLine}
        </Text>
      </View>
    );
  }

  const hasMore = all.length >= limit;

  return (
    <View className="flex-1 bg-pp-canvas">
      <View className="px-4 pt-3">
        <SearchBox value={filters.query} onChange={(q) => setFilters((f) => ({ ...f, query: q }))} label={copy.searchLabel} placeholder={copy.searchPlaceholder} clearLabel={copy.clearSearch} />
      </View>
      <FilterBar
        filters={filters}
        onChange={setFilters}
        onOpenMore={() => setFiltersOpen(true)}
        periods={(["TODAY", "WEEK", "MONTH"] as Exclude<Period, "ALL" | "DATES">[]).map((p) => [p, periods[p]] as const)}
        categories={usedCategories.slice(0, CHIP_LIMIT)}
        channels={usedChannels.slice(0, CHIP_LIMIT)}
        words={{ filters: words.filtersChip, filtersCount: words.filtersChipCount, moreFilters: words.moreFilters, group: words.filtersGroup }}
      />

      {query ? (
        <View className="px-4 pb-2 pt-1">
          <Card className="flex-row items-center gap-3 px-3.5 py-3" testID="search-summary">
            <View className="flex-1">
              <Text variant="body-sm" tabular className="text-pp-ink-muted">
                {words.searchMatches(totals.count, query)}
              </Text>
              <Text variant="headline-md" tabular>
                {words.searchSpent(formatNaira(totals.spentKobo))}
              </Text>
              {totals.receivedKobo > 0 ? (
                <Text variant="label-md" tabular className="text-pp-income">
                  {words.searchReceived(formatNaira(totals.receivedKobo))}
                </Text>
              ) : null}
            </View>
            <Button label={words.seeInInsights} variant="ghost" fullWidth={false} onPress={() => router.navigate("/insights")} testID="search-insights" />
          </Card>
        </View>
      ) : (
        <Text variant="body-sm" tabular className="px-4 pb-1 text-pp-ink-muted" numberOfLines={1} testID="activity-summary">
          {pickedCount(filters) > 0 ? words.filteredTotals(pickedNames.join(", "), formatNaira(totals.spentKobo), totals.receivedKobo > 0 ? formatNaira(totals.receivedKobo) : null) : words.allNewestFirst}
        </Text>
      )}

      <EntryList
        groups={groups}
        dayTitle={(g) => words.dayHeading(dayLabel(g.day, words, copy.periodToday), formatNaira(g.spentKobo))}
        dayIn={(g) => dayInWords(g, copy.dayIn)}
        entryTitle={titleOf}
        channelName={channelOf}
        onOpen={openEntry}
        refusedIds={onPhone.data.refusedIds}
        lang={lang}
        empty={
          <View className="mx-4 mt-2 gap-3 rounded-pp-lg border border-dashed border-pp-outline-strong p-6" testID="activity-no-match">
            <Text variant="title-md" className="text-center">
              {copy.noMatchTitle}
            </Text>
            <Text variant="body-md" className="text-center text-pp-ink-muted">
              {copy.noMatchBody}
            </Text>
            {isFiltering(filters) ? <Button label={copy.clearFilters} variant="tonal" onPress={() => setFilters(NO_FILTERS)} testID="activity-clear-filters" /> : null}
          </View>
        }
        footer={
          hasMore && shown.length > 0 ? (
            <View className="px-4 pt-2">
              <Button label={copy.moreOlder} variant="secondary" onPress={() => setLimit((l) => l + ACTIVITY_PAGE)} testID="activity-older" />
            </View>
          ) : null
        }
      />

      <FiltersSheet
        open={filtersOpen}
        filters={filters}
        categories={usedCategories}
        channels={usedChannels}
        countFor={(f) => applyFilters(all, f, categories.nameOf, channels.nameOf).length}
        onApply={(f) => {
          setFilters(f);
          setFiltersOpen(false);
        }}
        onClose={() => setFiltersOpen(false)}
        lang={lang}
      />
      <EntryDetailSheet
        open={sheet?.kind === "detail"}
        entry={sheet?.kind === "detail" ? (opened.data ?? null) : null}
        title={opened.data ? titleOf(opened.data) : ""}
        categoryName={opened.data ? categories.nameOf(opened.data.categoryId) : null}
        channelName={opened.data ? channels.nameOf(opened.data.accountId) : null}
        onClose={() => setSheet(null)}
        onEdit={() => sheet && setSheet({ kind: "edit", id: sheet.id })}
        onDelete={() => void removeOpened()}
        deleting={deleting}
        needsLook={needsLook}
        lang={lang}
      />
      <EditEntrySheet
        open={sheet?.kind === "edit"}
        entry={sheet?.kind === "edit" ? (opened.data ?? null) : null}
        categories={categories.list}
        channels={channels.list}
        onClose={() => setSheet((s) => (s ? { kind: "detail", id: s.id } : null))}
        onSave={saveEdit}
        needsLook={needsLook}
        lang={lang}
      />
    </View>
  );
}
