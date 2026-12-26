import { useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Alert, View } from "react-native";

import { Banknote, Landmark, Smartphone } from "@/components/settings/icons";
import { PageLoading, ReadProblem, SectionTitle, SettingsPage, useProblemToast, useSettingsLang } from "@/components/settings/parts";
import { PlaceSheet } from "@/components/settings/place-sheet";
import { presetsLeft } from "@/components/settings/settings-logic";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Chip } from "@/components/ui/chip";
import { CircleEllipsis, Handshake, Plus, type LucideIcon } from "@/components/ui/icons";
import { ListRow } from "@/components/ui/list-row";
import { Text } from "@/components/ui/text";
import { useToast } from "@/components/ui/toast";
import { settingsCopy } from "@/lib/messages/settings-copy";
import { settingsNativeCopy } from "@/lib/messages-native/settings-copy";
import { formatNaira } from "@/lib/money";
import { keys } from "@/lib/query/keys";
import { createMoneyPlace, removeMoneyPlace, updateMoneyPlace, useMoneyPlaces, type MoneyPlace, type MoneyPlaceInput, type MoneyPlaceType } from "@/lib/queries/settings";

/** One icon per kind (DESIGN.md icon map: Bank `Landmark`, Wallet app `Smartphone`, Cash `Banknote`). */
const KIND_ICON: Record<MoneyPlaceType, LucideIcon> = { BANK: Landmark, WALLET: Smartphone, CASH: Banknote, AJO: Handshake, OTHER: CircleEllipsis };

/**
 * Where your money lives (P5-Channels), as the web's channels screen: the places a person's money sits (banks, wallet
 * apps, cash, ajo). They are labels, so an entry can say where money came from or went. PennyPlan never connects to a
 * bank and never reads a balance. Common ones add with one tap; tapping a place changes it.
 */
export default function Channels() {
  const lang = useSettingsLang();
  const t = settingsCopy(lang);
  const n = settingsNativeCopy(lang);
  const places = useMoneyPlaces();
  const queryClient = useQueryClient();
  const toast = useToast();
  const failed = useProblemToast(lang);
  const [target, setTarget] = useState<string | null>(null);
  const [adding, setAdding] = useState<string | null>(null);
  const [removing, setRemoving] = useState<string | null>(null);

  const list = places.data ?? [];
  const say = (message: string) => toast.show({ message, aboveNav: false });
  const refresh = () => queryClient.invalidateQueries({ queryKey: keys.accounts });

  async function quickAdd(name: string, type: MoneyPlaceType) {
    setAdding(name);
    try {
      await createMoneyPlace({ name, type });
      await refresh();
      say(t.channelAdded(name));
    } catch (error) {
      failed(error);
    } finally {
      setAdding(null);
    }
  }

  async function save(input: MoneyPlaceInput, editing: MoneyPlace | null) {
    if (editing) await updateMoneyPlace(editing.id, input);
    else await createMoneyPlace(input);
    await refresh();
    say(editing ? t.settingSaved : t.channelAdded(input.name));
    setTarget(null);
  }

  function askRemove(place: MoneyPlace) {
    setTarget(null); // close the sheet first, then ask (a dialog never sits on top of a sheet)
    Alert.alert(t.channelRemoveTitle(place.name), t.channelRemoveBody, [
      { text: t.keepIt, style: "cancel" },
      { text: t.remove, style: "destructive", onPress: () => void remove(place) },
    ]);
  }

  async function remove(place: MoneyPlace) {
    setRemoving(place.id);
    try {
      await removeMoneyPlace(place.id);
      await refresh();
      say(t.channelRemoved(place.name));
    } catch (error) {
      failed(error);
    } finally {
      setRemoving(null);
    }
  }

  const body = () => {
    if (places.isPending) return <PageLoading lang={lang} />;
    if (places.isError) return <ReadProblem error={places.error} lang={lang} onRetry={() => void places.refetch()} retrying={places.isFetching} />;
    const left = presetsLeft(list);
    return (
      <>
        {list.length === 0 ? (
          <View className="items-center rounded-pp-lg border border-dashed border-pp-outline-strong p-6" testID="places-empty">
            <Text variant="body-md" className="text-center text-pp-ink-muted">
              {t.channelsEmpty}
            </Text>
          </View>
        ) : (
          <>
            <Card variant="list">
              {list.map((place, i) => (
                <ListRow
                  key={place.id}
                  divided={i > 0}
                  icon={KIND_ICON[place.type]}
                  title={place.name}
                  subtitle={place.openingBalanceKobo !== null ? `${t.channelKinds[place.type]} · ${formatNaira(place.openingBalanceKobo)}` : t.channelKinds[place.type]}
                  onPress={() => removing !== place.id && setTarget(place.id)}
                  testID={`place-${place.id}`}
                />
              ))}
            </Card>
            <Text variant="body-sm" className="ml-1 mt-2 text-pp-ink-muted">
              {n.channelsTapHint}
            </Text>
          </>
        )}

        {left.length > 0 ? (
          <>
            <SectionTitle text={t.channelsQuickLabel} />
            <View className="flex-row flex-wrap gap-2 py-1">
              {left.map((p) => (
                <Chip key={p.name} label={p.name} icon={Plus} disabled={adding !== null} onPress={() => void quickAdd(p.name, p.type)} testID={`preset-${p.name}`} />
              ))}
            </View>
          </>
        ) : null}

        <Button variant="tonal" className="mt-4" icon={Plus} label={t.channelsAddTitle} onPress={() => setTarget("new")} testID="place-add" />
      </>
    );
  };

  const editing = target && target !== "new" ? (list.find((p) => p.id === target) ?? null) : null;

  return (
    <SettingsPage title={t.channelsTitle} lang={lang} testID="channels-screen">
      <Text variant="body-md" className="mb-3 text-pp-ink-muted">
        {t.channelsIntro}
      </Text>
      {body()}
      <PlaceSheet target={target} editing={editing} list={list} onClose={() => setTarget(null)} onSave={save} onRemove={askRemove} lang={lang} />
    </SettingsPage>
  );
}
