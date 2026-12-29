import { colorScheme } from "nativewind";
import { useCallback, useState } from "react";

import { phoneKv, type PhoneKv } from "@/lib/widget/kv";

import { APPEARANCE_KEY, readAppearance, type AppearanceChoice } from "./appearance-store";

export { APPEARANCE_CHOICES, APPEARANCE_KEY, readAppearance, type AppearanceChoice } from "./appearance-store";

/**
 * Changing Settings › Appearance: keep the choice on the phone and hand it to NativeWind (`colorScheme.set`), which
 * every `pp-*` class and `usePalette()` follow at once, and which also sets the phone's own night mode for this app
 * (Android's dialogs and date picker follow). The start-up side is `appearance-store.ts`.
 */

/** Keeps a choice and applies it now. Returns false when it could not be kept (it still applies for this session). */
export function setAppearance(choice: AppearanceChoice, kv: PhoneKv = phoneKv): boolean {
  let kept = true;
  if (choice === "system") kv.remove(APPEARANCE_KEY);
  else kept = kv.set(APPEARANCE_KEY, choice);
  colorScheme.set(choice);
  return kept;
}

/** The Appearance row: the kept choice and a setter that keeps and applies it. */
export function useAppearance(kv: PhoneKv = phoneKv): [AppearanceChoice, (choice: AppearanceChoice) => void] {
  const [choice, setChoice] = useState<AppearanceChoice>(() => readAppearance(kv));
  const choose = useCallback(
    (next: AppearanceChoice) => {
      setChoice(next);
      setAppearance(next, kv);
    },
    [kv],
  );
  return [choice, choose];
}
