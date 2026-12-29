import { createContext, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";

import type { BusinessSells } from "@/lib/business/business-sells";
import type { Lang } from "@/lib/lang/messages";
import { langOf, onboardingText, type OnboardingText } from "@/lib/messages-native/onboarding-copy";
import type { Me, MeChanges } from "@/lib/queries/onboarding";

import type { Channel } from "./channels";
import type { SavedAccount } from "./setup-actions";
import type { UseFor } from "./setup-path";

/**
 * What the person has chosen so far, shared by the setup screens (each its own route in `app/onboarding/`, so the
 * phone's Back button works). Held for the whole of setup by `app/onboarding/_layout.tsx`: going back to a screen
 * shows what was chosen there, and a failed save never clears anything.
 */
type Income = NonNullable<MeChanges["incomePattern"]>;
type Language = NonNullable<MeChanges["language"]>;

export interface SetupState {
  name: string;
  language: Language;
  /** the answer tapped on screen 1 (null until tapped; the saved answer is `me.useFor`) */
  answer: UseFor | null;
  income: Income | null;
  /** what the business sells (B2-SetupBusiness), required on the business paths; null until tapped */
  sells: BusinessSells | null;
  picked: Channel[];
  /** the places saved on the account when the personal setup finished (for tagging the first spend) */
  accounts: SavedAccount[];
  /** the person as the server answered the save that finished setup (handed to `finishSetup`) */
  finished: Me | null;
}

interface SetupContextValue extends SetupState {
  set: (patch: Partial<SetupState>) => void;
  /** fill in from what the account already holds (a returning person has a name), once */
  seed: (me: Me) => void;
  /** the words, in the language chosen on screen 1 */
  lang: Lang;
  copy: OnboardingText;
}

const SetupContext = createContext<SetupContextValue | null>(null);

const START: SetupState = { name: "", language: "EN", answer: null, income: null, sells: null, picked: [], accounts: [], finished: null };

export function SetupProvider({ children, initial }: { children: ReactNode; initial?: Partial<SetupState> }) {
  const [state, setState] = useState<SetupState>({ ...START, ...initial });
  const seeded = useRef(false);
  const value = useMemo<SetupContextValue>(() => {
    const lang = langOf(state.language);
    return {
      ...state,
      lang,
      copy: onboardingText(lang),
      set: (patch) => setState((s) => ({ ...s, ...patch })),
      seed: (me) => {
        if (seeded.current) return;
        seeded.current = true;
        setState((s) => ({ ...s, name: me.name ?? s.name, language: me.language, income: me.incomePattern ?? s.income }));
      },
    };
  }, [state]);
  return <SetupContext.Provider value={value}>{children}</SetupContext.Provider>;
}

export function useSetup(): SetupContextValue {
  const value = useContext(SetupContext);
  if (!value) throw new Error("useSetup is used inside app/onboarding only (SetupProvider in its _layout)");
  return value;
}

/** Seed the setup state from GET /v1/me as soon as it is known. */
export function useSeedFrom(me: Me | undefined) {
  const { seed } = useSetup();
  useEffect(() => {
    if (me) seed(me);
  }, [me, seed]);
}
