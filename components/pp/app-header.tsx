import { memo, type ReactNode } from "react";
import { Pressable, View } from "react-native";

import { CircleCheckBig, CloudOff, RefreshCw, TriangleAlert, WifiOff, type LucideIcon } from "@/components/ui/icons";
import { Text } from "@/components/ui/text";
import { homeCopy } from "@/lib/messages/copy";
import { friendlyError, type Lang } from "@/lib/messages/messages";
import { type TokenColour } from "@/theme/colors";
import { usePalette } from "@/theme/palette";

/**
 * The signed-in top bar (Home artboard): the PennyPlan mark on the left (or a `leading` element, e.g. the business
 * Personal | Business switch), then the sync mark and the account avatar, each a 48 px target with a spoken label.
 *
 * The sync mark is small and honest and never blocks anything (DESIGN.md "States"): all saved (green tick), sending,
 * waiting to send (n), offline, or "check this" (an entry the server could not take is kept on the phone and needs a look:
 * DESIGN.md "Check this `TriangleAlert`"). Offline, waiting and check are amber, never red. Words come from `lib/messages`.
 * Which state shows is decided in `lib/auth/phone.ts` (`syncMarkFor`).
 */
export type SyncState = "saved" | "sending" | "waiting" | "offline" | "check";

export interface AppHeaderProps {
  sync: SyncState;
  /** how many entries are still on the phone */
  pending?: number;
  /** how many changes the server could not take (kept on the phone, waiting for a fix): the "check" state's words */
  refused?: number;
  /** the person's initials for the avatar ("AO") */
  initials: string;
  onAccountPress: () => void;
  /** e.g. open the "On this phone" outbox screen */
  onSyncPress?: () => void;
  leading?: ReactNode;
  lang?: Lang;
}

interface Mark {
  icon: LucideIcon;
  tone: TokenColour;
  label: string;
}

export function syncMark(sync: SyncState, pending: number, lang: Lang, refused = 0): Mark {
  const copy = homeCopy(lang);
  switch (sync) {
    case "offline":
      return { icon: WifiOff, tone: "warning", label: friendlyError({ offline: true }, lang).title };
    case "sending":
      return { icon: RefreshCw, tone: "ink-muted", label: copy.waitingToSend(Math.max(pending, 1)) };
    case "check":
      return { icon: TriangleAlert, tone: "warning", label: copy.needLook(Math.max(refused, 1)) };
    case "waiting":
      return { icon: CloudOff, tone: "warning", label: copy.waitingToSend(Math.max(pending, 1)) };
    default:
      return { icon: CircleCheckBig, tone: "income", label: copy.allSaved };
  }
}

/** The PennyPlan mark: three orange coins and a small ink one (navy in light, #F1F5F9 in dark: Main-Dark), with the "pennyplan" word. Decorative here. */
export function Logo({ onDark = false }: { onDark?: boolean }) {
  return (
    <View className="flex-row items-center gap-2" accessible={false} importantForAccessibility="no-hide-descendants">
      <View className="w-6 flex-row flex-wrap gap-0.5">
        <View className="h-2.5 w-2.5 rounded-full bg-pp-brand" />
        <View className="h-2.5 w-2.5 rounded-full bg-pp-brand" />
        <View className="h-2.5 w-2.5 rounded-full bg-pp-brand" />
        <View className={`m-0.5 h-1.5 w-1.5 rounded-full ${onDark ? "bg-pp-on-hero" : "bg-pp-ink"}`} />
      </View>
      <Text variant="title-md" weight="regular" className={onDark ? "text-pp-on-hero" : "text-pp-ink"}>
        penny
        <Text variant="title-md" weight="extrabold" className={onDark ? "text-pp-brand-on-dark" : "text-pp-brand"}>
          plan
        </Text>
      </Text>
    </View>
  );
}

export const AppHeader = memo(function AppHeader({ sync, pending = 0, refused = 0, initials, onAccountPress, onSyncPress, leading, lang = "EN" }: AppHeaderProps) {
  const { colour } = usePalette();
  const mark = syncMark(sync, pending, lang, refused);
  const Icon = mark.icon;
  return (
    <View className="h-14 flex-row items-center justify-between border-b border-pp-outline bg-pp-surface pl-4 pr-1">
      {leading ?? <Logo />}
      <View className="flex-row items-center">
        <Pressable
          accessibilityRole={onSyncPress ? "button" : "text"}
          accessibilityLabel={mark.label}
          disabled={!onSyncPress}
          onPress={onSyncPress}
          className="h-touch w-touch items-center justify-center rounded-pp-md active:bg-pp-sunken"
          testID="header-sync"
        >
          <Icon size={22} strokeWidth={1.75} color={colour(mark.tone)} />
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={homeCopy(lang).navSettings}
          onPress={onAccountPress}
          className="h-touch w-touch items-center justify-center rounded-full active:bg-pp-sunken"
          testID="header-account"
        >
          <View className="h-9 w-9 items-center justify-center rounded-full bg-pp-hero">
            <Text variant="label-md" weight="bold" className="text-pp-on-hero">
              {initials}
            </Text>
          </View>
        </Pressable>
      </View>
    </View>
  );
});
