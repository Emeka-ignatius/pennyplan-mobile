import { useFocusEffect } from "expo-router";
import { useCallback, useState } from "react";

/**
 * true while this screen is the one in front. Someone with both sides has the personal Home mounted under the Business
 * Home (and the other way round); each Home writes the widget's snapshot only while it is in front, so the widget shows
 * the side whose Home was opened last.
 */
export function useScreenFocused(): boolean {
  const [focused, setFocused] = useState(false);
  useFocusEffect(
    useCallback(() => {
      setFocused(true);
      return () => setFocused(false);
    }, []),
  );
  return focused;
}
