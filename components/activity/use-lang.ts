import { useQuery } from "@tanstack/react-query";

import { langOf, type Lang } from "@/lib/lang";
import { meQuery } from "@/lib/queries/me";

/** The person's language for these screens (every language the web offers; lib/lang). */
export function useLang(): Lang {
  const me = useQuery(meQuery);
  return langOf(me.data?.language);
}
