import { useQuery } from "@tanstack/react-query";

import type { Lang } from "@/lib/messages/messages";
import { meQuery } from "@/lib/queries/me";

/** The person's language for these screens: Pidgin when they chose it, English otherwise (the same rule as the tabs layout). */
export function useLang(): Lang {
  const me = useQuery(meQuery);
  return me.data?.language === "PCM" ? "PCM" : "EN";
}
