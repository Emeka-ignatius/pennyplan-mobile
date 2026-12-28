import { useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Alert, View } from "react-native";

import { CategoryTile } from "@/components/pp/category-tile";
import { CategorySheet, type CategorySave } from "@/components/settings/category-sheet";
import { PageLoading, ReadProblem, SectionTitle, SettingsPage, useProblemToast, useSettingsLang } from "@/components/settings/parts";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Plus } from "@/components/ui/icons";
import { ListRow } from "@/components/ui/list-row";
import { Text } from "@/components/ui/text";
import { useToast } from "@/components/ui/toast";
import { settingsCopy } from "@/lib/messages/settings-copy";
import { settingsNativeCopy } from "@/lib/messages-native/settings-copy";
import { createCategory, refreshCategories, removeCategory, renameCategory, useManagedCategories, type CategoryKind, type ManagedCategory } from "@/lib/queries/settings";

const KINDS: readonly CategoryKind[] = ["EXPENSE", "INCOME"];

/**
 * Categories (the web's categories screen): the built-in ones are always there and cannot be changed; people add their
 * own for things only they spend on, rename them, and remove them (entries already logged keep a removed one). Every
 * change re-reads the list through lib/queries/lookups.ts, so quick add and Activity show the new names at once.
 * Removing cannot be undone (the API has no way back), so it asks first, after the sheet closes (DESIGN.md "Dialog").
 */
export default function Categories() {
  const lang = useSettingsLang();
  const t = settingsCopy(lang);
  const n = settingsNativeCopy(lang);
  const categories = useManagedCategories();
  const queryClient = useQueryClient();
  const toast = useToast();
  const failed = useProblemToast(lang);
  const [target, setTarget] = useState<string | null>(null);
  const [removing, setRemoving] = useState<string | null>(null);

  const all = categories.data ?? [];
  const own = all.filter((c) => !c.isDefault);
  const say = (message: string) => toast.show({ message, aboveNav: false });

  async function save(change: CategorySave) {
    if ("rename" in change) await renameCategory(change.rename.id, change.rename.name);
    else await createCategory(change.create);
    await refreshCategories(queryClient);
    say("rename" in change ? t.categoryRenamed : t.categoryAdded(change.create.name));
    setTarget(null);
  }

  function askRemove(category: ManagedCategory) {
    setTarget(null); // close the sheet first, then ask (a dialog never sits on top of a sheet)
    Alert.alert(t.categoryRemoveTitle(category.name), t.categoryRemoveBody, [
      { text: t.keepIt, style: "cancel" },
      { text: t.remove, style: "destructive", onPress: () => void remove(category) },
    ]);
  }

  async function remove(category: ManagedCategory) {
    setRemoving(category.id);
    try {
      await removeCategory(category.id);
      await refreshCategories(queryClient);
      say(t.categoryRemoved(category.name));
    } catch (error) {
      failed(error);
    } finally {
      setRemoving(null);
    }
  }

  const body = () => {
    if (categories.isPending) return <PageLoading lang={lang} />;
    if (categories.isError) return <ReadProblem error={categories.error} lang={lang} onRetry={() => void categories.refetch()} retrying={categories.isFetching} />;
    return (
      <>
        <SectionTitle text={t.categoriesYours} />
        {own.length === 0 ? (
          <View className="items-center rounded-pp-lg border border-dashed border-pp-outline-strong p-6" testID="categories-none-own">
            <Text variant="body-md" className="text-center text-pp-ink-muted">
              {t.categoriesNoneOwn}
            </Text>
          </View>
        ) : (
          <>
            <Card variant="list">
              {own.map((c, i) => (
                <ListRow
                  key={c.id}
                  divided={i > 0}
                  leading={<CategoryTile categoryId={c.id} type={c.kind} />}
                  title={c.name}
                  subtitle={t.categoryKinds[c.kind]}
                  onPress={() => removing !== c.id && setTarget(c.id)}
                  testID={`category-${c.id}`}
                />
              ))}
            </Card>
            <Text variant="body-sm" className="ml-1 mt-2 text-pp-ink-muted">
              {n.categoriesTapHint}
            </Text>
          </>
        )}
        <Button className="mt-3" icon={Plus} label={t.categoryAdd} onPress={() => setTarget("new")} testID="category-add" />

        {KINDS.map((kind) => (
          <View key={kind}>
            <SectionTitle text={`${t.categoriesBuiltIn} · ${t.categoryKinds[kind]}`} />
            <Card variant="list" testID={`categories-built-in-${kind}`}>
              {all
                .filter((c) => c.isDefault && c.kind === kind)
                .map((c, i) => (
                  <View key={c.id} className={`min-h-14 flex-row items-center gap-3 py-2 pr-2.5 ${c.parentId ? "pl-12" : "pl-3.5"} ${i > 0 ? "border-t border-pp-outline" : ""}`} testID={`built-in-${c.id}`}>
                    <CategoryTile categoryId={c.id} type={c.kind} />
                    <Text variant="body-md" className="min-w-0 flex-1 text-pp-ink" numberOfLines={1}>
                      {c.name}
                    </Text>
                  </View>
                ))}
            </Card>
          </View>
        ))}
      </>
    );
  };

  const editing = target && target !== "new" ? (own.find((c) => c.id === target) ?? null) : null;

  return (
    <SettingsPage title={t.categoriesTitle} lang={lang} testID="categories-screen">
      <Text variant="body-md" className="mb-1 text-pp-ink-muted">
        {t.categoriesIntro}
      </Text>
      {body()}
      <CategorySheet target={target} editing={editing} all={all} onClose={() => setTarget(null)} onSave={save} onRemove={askRemove} lang={lang} />
    </SettingsPage>
  );
}
