import { router } from "expo-router";
import { useEffect, useState } from "react";
import { View } from "react-native";

import { deviceTourStore, HOME_TOUR, type TourStore } from "@/components/onboarding/use-home-tour";
import { Button } from "@/components/ui/button";
import { ChartLine, CircleCheckBig, ShieldCheck, Store, type LucideIcon } from "@/components/ui/icons";
import { Sheet } from "@/components/ui/sheet";
import { Text } from "@/components/ui/text";
import { langOf } from "@/lib/lang";
import { businessWords } from "@/lib/messages-native/business-copy";
import { businessScreenCopy } from "@/lib/messages-native/business-screens-copy";
import { PennyMascot } from "@/components/onboarding/penny-mascot";
import { formatNaira } from "@/lib/money";
import { useMe } from "@/lib/queries/me";
import { useBusinessState } from "@/lib/queries/onboarding";
import { isTourSeen, readDeviceSeen } from "@/lib/tour/tour-logic";
import { usePalette } from "@/theme/palette";

import { announcementKey, showBusinessAnnouncement } from "./business-logic";

/** the web waits 1.2 s so Home has drawn first */
export const ANNOUNCE_DELAY_MS = 1200;

/** Seen once, per person, on this phone (the web keeps `{ done: true }` under the same key). Reads and writes never throw. */
export function announcementSeen(store: TourStore, userId: string): boolean {
  try {
    return (JSON.parse(store.getItem(announcementKey(userId)) ?? "null") as { done?: boolean } | null)?.done === true;
  } catch {
    return false;
  }
}
export function rememberAnnouncement(store: TourStore, userId: string) {
  try {
    store.setItem(announcementKey(userId), JSON.stringify({ done: true }));
  } catch {
    // not remembered: at worst it shows once more
  }
}

/**
 * "Business mode is new" (B2-Announce), as the web's BusinessAnnouncement: once per person on this phone, only where the server has
 * Business mode and the person never turned it on, and only once they have settled in (set up and past the Home tour, so the two
 * never meet). "Set up my business" opens the business settings; closing or "Maybe later" both count as seen. The tabs layout mounts
 * it on the personal Home only.
 */
export function BusinessAnnouncement({ store = deviceTourStore, delayMs = ANNOUNCE_DELAY_MS }: { store?: TourStore; delayMs?: number }) {
  const { colour } = usePalette();
  const me = useMe();
  const business = useBusinessState();
  const lang = langOf(me.data?.language);
  const b = businessWords(lang);
  const userId = me.data?.id;
  const [open, setOpen] = useState(false);
  const [dismissed, setDismissed] = useState(false);

  const settled = !!userId && isTourSeen(HOME_TOUR, me.data?.toursSeen, readDeviceSeen(store, userId));
  const eligible =
    !dismissed &&
    !!userId &&
    !!business.data &&
    showBusinessAnnouncement({ settled, available: business.data.available, hasBusiness: !!business.data.business, seen: announcementSeen(store, userId) });

  useEffect(() => {
    if (!eligible || open) return;
    const timer = setTimeout(() => setOpen(true), delayMs);
    return () => clearTimeout(timer);
  }, [eligible, open, delayMs]);

  const close = () => {
    if (userId) rememberAnnouncement(store, userId);
    setDismissed(true);
    setOpen(false);
  };
  const setUp = () => {
    close();
    router.push("/business/settings");
  };

  const steps: [LucideIcon, string, string][] = [
    [Store, b.announceStep1, b.announceStep1Body],
    [ChartLine, b.announceStep2, b.announceStep2Body],
    [CircleCheckBig, b.announceStep3, b.announceStep3Body],
  ];

  return (
    <Sheet open={open} onClose={close} title={b.announceTitle} closeLabel={b.announceClose} lang={lang} testID="business-announce">
      <View className="gap-4">
        <AnnounceBanner lang={lang} />
        <View className="self-start rounded-full bg-pp-brand-container px-3 py-1">
          <Text variant="overline" className="text-pp-on-brand-container">
            {b.announceBadge}
          </Text>
        </View>
        <Text variant="body-lg" className="text-pp-ink-muted">
          {b.announceIntro}
        </Text>
        {steps.map(([Icon, head, body]) => (
          <View key={head} className="flex-row items-start gap-3">
            <View className="h-10 w-10 items-center justify-center rounded-pp-md bg-pp-brand-container" importantForAccessibility="no-hide-descendants">
              <Icon size={22} strokeWidth={1.75} color={colour("on-brand-container")} />
            </View>
            <View className="flex-1">
              <Text variant="label-lg">{head}</Text>
              <Text variant="body-sm" className="mt-0.5 text-pp-ink-muted">
                {body}
              </Text>
            </View>
          </View>
        ))}
        <View className="flex-row items-start gap-2">
          <ShieldCheck size={14} strokeWidth={1.75} color={colour("ink-muted")} />
          <Text variant="body-sm" className="flex-1 text-pp-ink-muted">
            {b.announcePrivate}
          </Text>
        </View>
        <Button label={b.announceCta} onPress={setUp} testID="business-announce-cta" />
        <Button variant="ghost" label={b.announceLater} onPress={close} testID="business-announce-later" />
      </View>
    </Sheet>
  );
}

/**
 * The picture at the top of B2-Announce: a navy card with "PennyPlan Business", a small profit card, a WhatsApp-style "b sold 12500"
 * and Penny. Sample figures, drawn as a picture: hidden from screen readers.
 */
/** The sample sale in the picture: ₦12,500, as the artboard shows it. */
const SAMPLE_TODAY_KOBO = 1_250_000;

function AnnounceBanner({ lang }: { lang: Parameters<typeof businessScreenCopy>[0] }) {
  const s = businessScreenCopy(lang);
  return (
    <View accessible={false} importantForAccessibility="no-hide-descendants" className="h-[168px] overflow-hidden rounded-pp-xl bg-pp-navy dark:border dark:border-pp-outline" testID="business-announce-banner">
      <Text variant="label-lg" weight="bold" className="absolute left-4 top-4 text-pp-on-navy">
        {`${s.bannerBrand} `}
        <Text variant="label-lg" weight="bold" className="text-pp-brand-on-dark">
          {s.bannerBusiness}
        </Text>
      </Text>
      <View className="absolute left-4 top-[52px] w-[150px] rounded-pp-lg bg-pp-surface p-3">
        <Text variant="overline" className="text-pp-ink-muted" numberOfLines={1}>
          {s.bannerProfit}
        </Text>
        <Text variant="headline-md" className="mt-1 text-pp-income" tabular>
          {s.bannerAmount}
        </Text>
        <Text variant="label-sm" weight="regular" className="mt-0.5 text-pp-ink-muted" tabular>
          {s.bannerToday(formatNaira(SAMPLE_TODAY_KOBO))}
        </Text>
      </View>
      <View className="absolute left-[180px] top-[54px] rounded-pp-md rounded-br-pp-xs bg-pp-income-container px-2.5 py-2">
        <Text variant="label-md" className="text-pp-ink" tabular>
          {s.bannerChat(String(SAMPLE_TODAY_KOBO / 100))}
        </Text>
        <Text variant="label-sm" weight="regular" className="mt-0.5 text-right text-pp-ink-muted">
          {s.bannerTime}
        </Text>
      </View>
      <View className="absolute bottom-1 right-3">
        <PennyMascot width={64} />
      </View>
    </View>
  );
}
