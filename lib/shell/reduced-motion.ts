import { useReducedMotion } from "react-native-reanimated";

/**
 * "Reduce motion" (Android: Remove animations) as the phone was set when the app started. One small door so screens
 * and tests read it the same way (DESIGN.md "Motion": respect it).
 */
export function usePrefersReducedMotion(): boolean {
  return useReducedMotion();
}
