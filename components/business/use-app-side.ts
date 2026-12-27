import { useMe } from "@/lib/queries/me";
import { useMyBusiness } from "@/lib/queries/business";

import { appSide, type AppSide, type MyBusiness } from "./business-logic";

/**
 * Which layout this person gets (see `appSide`): the personal tabs, the personal tabs with the Personal | Business switch, or the
 * business-only layout. Someone with no business (most people) gets "personal", and the personal layout stays exactly as it was.
 */
export function useAppSide(): { side: AppSide; my: MyBusiness } {
  const me = useMe();
  const my = useMyBusiness();
  return { side: appSide(me.data?.useFor, my.status), my };
}
