import { router, usePathname } from "expo-router";
import { useEffect, type ReactNode } from "react";

import { deviceTourStore, type TourStore } from "@/components/onboarding/use-home-tour";
import type { Lang } from "@/lib/messages/messages";
import { useMe } from "@/lib/queries/me";

import { BusinessAnnouncement } from "./business-announcement";
import { ModeSwitch } from "./mode-switch";
import { takeOpenBusinessSettings } from "./other-account";
import { useAppSide } from "./use-app-side";

export interface PersonalSide {
  /** a business-only account: the personal tabs send it to the business screens */
  toBusiness: boolean;
  /** "My business" said, the business answer not known yet: draw nothing rather than flash the personal Home */
  waiting: boolean;
  /** the AppHeader's left side: the Personal | Business switch on the personal Home for someone with both; otherwise the logo */
  leading: ReactNode | undefined;
  /** drawn after the tabs: the "Business mode is new" pop-up, on the personal Home only */
  extras: ReactNode;
}

/**
 * What Business mode adds to the personal tabs layout, in one hook so that layout changes by a few lines. For someone with no
 * business (most people) nothing changes: no redirect, no switch (the logo stays), and only the announcement, which shows once
 * at most and only where the server has Business mode.
 */
export function usePersonalSide(lang: Lang, store: TourStore = deviceTourStore): PersonalSide {
  const { side } = useAppSide();
  const pathname = usePathname();
  const me = useMe();
  const onHome = pathname === "/home";
  const userId = me.data?.id;

  // "Use that account instead" (setup screen 1) asked for the business settings after this sign-in.
  useEffect(() => {
    if (userId && takeOpenBusinessSettings(store)) router.push("/business/settings");
  }, [userId, store]);

  return {
    toBusiness: side === "business-only",
    waiting: side === "waiting",
    leading: side === "both" && onHome ? <ModeSwitch current="personal" onPersonal={() => undefined} onBusiness={() => router.navigate("/business")} lang={lang} /> : undefined,
    extras: onHome && side === "personal" ? <BusinessAnnouncement store={store} /> : null,
  };
}
