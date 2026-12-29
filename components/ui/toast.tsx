import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { AccessibilityInfo, Pressable, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { usePalette } from "@/theme/palette";
import { spacing } from "@/theme/tokens";

import { Check } from "./icons";
import { TOAST_INFO_MS, TOAST_UNDO_MS } from "./pending-decisions";
import { Text } from "./text";

/**
 * DESIGN.md toast: navy, bottom centre above the nav, one at a time, with an optional action ("Undo"). It is always
 * calm navy, never red, whatever it says (offline is normal). Time on screen (SPEC 13.1 item 5, pending-decisions.ts):
 * 10 s when it carries Undo, 4 s for information.
 *
 *   const toast = useToast();
 *   toast.show({ message: copy.saved, action: { label: copy.undo, onPress: undo } });
 *   toast.show({ message: copy.savedOnPhone });
 *
 * `ToastProvider` sits once in the root layout. A new toast replaces the one showing.
 */
export interface ToastOptions {
  message: string;
  action?: { label: string; onPress: () => void };
  /** false on screens without the bottom nav (sheets closed, sign-in), so the toast sits at the bottom edge */
  aboveNav?: boolean;
  /** a tick before the words, for "saved" (B1-BusinessSaved), with the words in semibold */
  tick?: boolean;
}

interface ToastApi {
  show: (options: ToastOptions) => void;
  hide: () => void;
}

const ToastContext = createContext<ToastApi | null>(null);

/** How long a toast stays: 10 s with Undo, 4 s for information. */
export const toastDuration = (options: Pick<ToastOptions, "action">): number => (options.action ? TOAST_UNDO_MS : TOAST_INFO_MS);

const NAV_PX = parseInt(spacing.nav, 10);
const GUTTER = parseInt(spacing.gutter, 10);

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toast, setToast] = useState<(ToastOptions & { key: number }) | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const insets = useSafeAreaInsets();
  const { colour } = usePalette();

  const hide = useCallback(() => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
    setToast(null);
  }, []);

  const show = useCallback(
    (options: ToastOptions) => {
      if (timer.current) clearTimeout(timer.current);
      setToast({ ...options, key: Date.now() });
      AccessibilityInfo.announceForAccessibility(options.message);
      timer.current = setTimeout(hide, toastDuration(options));
    },
    [hide],
  );

  useEffect(() => () => (timer.current ? clearTimeout(timer.current) : undefined), []);

  const api = useMemo(() => ({ show, hide }), [show, hide]);
  const bottom = insets.bottom + (toast?.aboveNav === false ? GUTTER : NAV_PX + 8);

  return (
    <ToastContext.Provider value={api}>
      {children}
      {toast ? (
        <View pointerEvents="box-none" style={{ position: "absolute", left: GUTTER, right: GUTTER, bottom }}>
          <View
            key={toast.key}
            accessibilityRole="alert"
            accessibilityLiveRegion="polite"
            className="min-h-control flex-row items-center justify-between gap-2 rounded-pp-md bg-pp-navy py-0.5 pl-3.5 pr-1 shadow-pp-2"
            testID="toast"
          >
            {toast.tick ? (
              <View importantForAccessibility="no-hide-descendants" testID="toast-tick">
                <Check size={20} strokeWidth={1.75} color={colour("on-navy")} />
              </View>
            ) : null}
            <Text variant={toast.tick ? "label-md" : "body-sm"} className="flex-1 text-pp-on-navy" tabular>
              {toast.message}
            </Text>
            {toast.action ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={toast.action.label}
                onPress={() => {
                  const run = toast.action?.onPress;
                  hide();
                  run?.();
                }}
                className="h-touch min-w-16 items-center justify-center rounded-pp-sm px-3 active:bg-pp-hero"
                testID="toast-action"
              >
                <Text variant="label-lg" className="text-pp-brand-on-dark">
                  {toast.action.label}
                </Text>
              </Pressable>
            ) : null}
          </View>
        </View>
      ) : null}
    </ToastContext.Provider>
  );
}

export function useToast(): ToastApi {
  const api = useContext(ToastContext);
  if (!api) throw new Error("useToast needs <ToastProvider> (it lives in app/_layout.tsx)");
  return api;
}
