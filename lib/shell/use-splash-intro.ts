import { useCallback, useEffect, useState } from "react";
import { usePrefersReducedMotion } from "./reduced-motion";

import { INTRO_MS, markIntroFinished, onIntroCancel, shouldPlayIntro } from "./intro";

export interface SplashIntro {
  /** the intro animates on this mount */
  play: boolean;
  /** the app may move on (the intro ended, was skipped, or never played) */
  done: boolean;
  /** a tap on the splash: end the intro now */
  skip: () => void;
}

/**
 * The splash intro for "/" (lib/shell/intro.ts has the rules). `pathname` is the route on screen: when a link takes
 * the app somewhere else while the intro plays, the intro ends so it never holds that route back.
 */
export function useSplashIntro(pathname: string): SplashIntro {
  const reducedMotion = usePrefersReducedMotion();
  const [play] = useState(() => shouldPlayIntro(reducedMotion));
  const [done, setDone] = useState(!play);
  const finish = useCallback(() => {
    markIntroFinished();
    setDone(true);
  }, []);

  useEffect(() => {
    if (!play) {
      markIntroFinished();
      return;
    }
    const timer = setTimeout(finish, INTRO_MS);
    const off = onIntroCancel(finish);
    return () => {
      clearTimeout(timer);
      off();
    };
  }, [play, finish]);

  // A link took the app elsewhere while the intro played: it counts as over (and never plays again).
  const leftHome = pathname !== "/";
  useEffect(() => {
    if (leftHome) markIntroFinished();
  }, [leftHome]);

  return { play, done: done || leftHome, skip: finish };
}
