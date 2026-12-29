import { useCallback, useEffect, useRef, useState } from "react";
import { useReducedMotion } from "react-native-reanimated";

import type { Lang } from "@/lib/lang/messages";
import type { Me, MeChanges } from "@/lib/queries/onboarding";

import type { Channel } from "./channels";
import { NOTHING_DONE, runSettingUp, SETUP_STEPS, type SettingUpDeps, type SettingUpInput, type SetupProgress, type SetupStep, type StepState } from "./setting-up";
import { setupProblem } from "./setup-actions";

type Income = NonNullable<MeChanges["incomePattern"]>;

/** The phone's "Remove animations" setting (Reanimated reads it once, at start, so the first frame is already right). */
export const useCalmMotion = (): boolean => useReducedMotion();

/**
 * When each part of P1-SettingUp may show, in ms after the screen opens (the artboard's timings). A row's tick waits for
 * its moment so the build-up reads, but only ever shows once that step is really done; the work itself never waits.
 * `ready` is the least time the screen shows before the button rises in. With the phone's animations off: no waiting.
 */
export const REVEAL_AT: Record<SetupStep | "ready", number> = { places: 800, categories: 1500, home: 2200, ready: 2500 };

/** Which moments have passed since the screen opened. All at once when animations are off. */
export function useRevealClock(calm: boolean): Record<SetupStep | "ready", boolean> {
  const [passed, setPassed] = useState({ places: false, categories: false, home: false, ready: false });
  useEffect(() => {
    if (calm) return;
    const timers = (Object.keys(REVEAL_AT) as (keyof typeof REVEAL_AT)[]).map((key) => setTimeout(() => setPassed((p) => (p[key] ? p : { ...p, [key]: true })), REVEAL_AT[key]));
    return () => timers.forEach(clearTimeout);
  }, [calm]);
  return calm ? ALL_PASSED : passed;
}
const ALL_PASSED = { places: true, categories: true, home: true, ready: true };

/**
 * Runs the setting-up work once when the screen opens, and again from "Try again" (only what did not finish). One run at
 * a time: a second start while one is in flight does nothing. `onProgress` hears each finished result (to keep the
 * places and the person in the setup state for the first-spend screen).
 */
export function useSettingUpRun({
  income,
  finish,
  picked,
  deps,
  lang,
  couldNotSave,
  onProgress,
}: {
  income: Income | null;
  /** My business: what ends setup instead of saving how money comes in (see `SettingUpInput`) */
  finish?: () => Promise<Me>;
  picked: Channel[];
  deps: SettingUpDeps;
  lang: Lang;
  couldNotSave: string;
  onProgress: (progress: SetupProgress) => void;
}) {
  const [steps, setSteps] = useState<Record<SetupStep, StepState>>(() => Object.fromEntries(SETUP_STEPS.map((s) => [s, "waiting"])) as Record<SetupStep, StepState>);
  const [running, setRunning] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const progress = useRef<SetupProgress>(NOTHING_DONE);
  const inFlight = useRef(false);
  const alive = useRef(true);
  // the latest of each, read when a run starts (the run itself is started from an effect and a button)
  const latest = useRef({ income, finish, picked, deps, lang, couldNotSave, onProgress });
  useEffect(() => {
    latest.current = { income, finish, picked, deps, lang, couldNotSave, onProgress };
  });

  const start = useCallback(async () => {
    const now = latest.current;
    const input: SettingUpInput | null = now.finish ? { picked: now.picked, income: now.income, finish: now.finish } : now.income ? { picked: now.picked, income: now.income } : null;
    if (inFlight.current || !input) return;
    inFlight.current = true;
    setRunning(true);
    setProblem(null);
    try {
      await runSettingUp(input, progress.current, now.deps, {
        onStep: (step, state) => alive.current && setSteps((s) => (s[step] === state ? s : { ...s, [step]: state })),
        onProgress: (next) => {
          progress.current = next;
          if (alive.current) latest.current.onProgress(next);
        },
      });
    } catch (error) {
      if (alive.current) setProblem(setupProblem(error, now.lang, now.couldNotSave));
    } finally {
      inFlight.current = false;
      if (alive.current) setRunning(false);
    }
  }, []);

  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);

  return { steps, running, problem, start, inFlight };
}
