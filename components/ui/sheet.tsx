import { useCallback, useEffect, useMemo, useState, type ReactNode } from "react";
import { AccessibilityInfo, Animated, Easing, KeyboardAvoidingView, Modal, PanResponder, Pressable, StyleSheet, View, useWindowDimensions } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import type { Lang } from "@/lib/messages/messages";
import { uiCopy } from "@/lib/messages-native/ui-copy";
import { usePalette } from "@/theme/palette";

import { X } from "./icons";
import { Text } from "./text";

/**
 * DESIGN.md bottom sheet: 28 px top corners, a 36 × 4 handle, up to 90% of the screen, navy scrim at 60%. Swipe down,
 * a tap on the scrim, the Android back button and the visible ✕ all close it.
 *
 * Closing never asks "Discard?" (SPEC 13.1 item 9): whatever was typed stays as a draft and is there next time. Keep the
 * sheet's form in `useSheetDraft(name, initial)` instead of `useState`, and call `clear()` after a save.
 *
 * Built on React Native's own Modal and Animated (no sheet library): nothing extra to download, a native back button,
 * and transform/opacity animations on the native thread, 220 ms (DESIGN.md "Motion"), with a fade only when the phone
 * asks for reduced motion. A sheet library (e.g. @gorhom/bottom-sheet) adds snap points we don't need, and its current
 * release is not yet proven on gesture-handler 3 / Reanimated 4.
 */
export interface SheetProps {
  open: boolean;
  onClose: () => void;
  title: string;
  children: ReactNode;
  /** words for the ✕ (defaults to "Close") */
  closeLabel?: string;
  lang?: Lang;
  /** the first-run "log your first spend" sheet: a bolder 40 px top-left corner (DESIGN.md "Shapes") */
  bold?: boolean;
  testID?: string;
}

const DURATION = 220;
const EASE = Easing.bezier(0.2, 0, 0, 1);
/** a swipe further than this (px), or faster than this (px/ms), closes the sheet */
const SWIPE_CLOSE_DISTANCE = 80;
const SWIPE_CLOSE_SPEED = 0.5;

export function Sheet({ open, onClose, title, children, closeLabel, lang = "EN", bold = false, testID }: SheetProps) {
  const { colour } = usePalette();
  const { height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const [mounted, setMounted] = useState(open);
  // Opening mounts at once (derived from the prop during render); closing unmounts after the slide-out finishes.
  if (open && !mounted) setMounted(true);
  const [reduceMotion, setReduceMotion] = useState(false);
  const [progress] = useState(() => new Animated.Value(0)); // 0 closed, 1 open
  const [drag] = useState(() => new Animated.Value(0));

  useEffect(() => {
    AccessibilityInfo.isReduceMotionEnabled()
      .then(setReduceMotion)
      .catch(() => undefined);
  }, []);

  useEffect(() => {
    if (open) {
      drag.setValue(0);
      Animated.timing(progress, { toValue: 1, duration: DURATION, easing: EASE, useNativeDriver: true }).start();
    } else {
      Animated.timing(progress, { toValue: 0, duration: DURATION, easing: EASE, useNativeDriver: true }).start(({ finished }) => {
        if (finished) setMounted(false);
      });
    }
  }, [open, progress, drag]);

  const close = useCallback(() => onClose(), [onClose]);
  const pan = useMemo(
    () =>
      PanResponder.create({
      onMoveShouldSetPanResponder: (_, g) => g.dy > 6 && Math.abs(g.dy) > Math.abs(g.dx),
      onPanResponderMove: (_, g) => drag.setValue(Math.max(0, g.dy)),
      onPanResponderRelease: (_, g) => {
        if (g.dy > SWIPE_CLOSE_DISTANCE || g.vy > SWIPE_CLOSE_SPEED) onClose();
        else Animated.timing(drag, { toValue: 0, duration: 150, easing: EASE, useNativeDriver: true }).start();
      },
    }),
    [onClose, drag],
  );

  if (!mounted) return null;

  const slide = reduceMotion ? 0 : height;
  const translateY = Animated.add(progress.interpolate({ inputRange: [0, 1], outputRange: [slide, 0] }), drag);
  const panelOpacity = reduceMotion ? progress : 1;

  return (
    <Modal visible transparent animationType="none" statusBarTranslucent navigationBarTranslucent onRequestClose={close} testID={testID}>
      <KeyboardAvoidingView behavior="padding" style={styles.fill}>
        <Animated.View style={[StyleSheet.absoluteFill, { opacity: progress }]}>
          <Pressable className="flex-1 bg-pp-scrim" onPress={close} accessibilityRole="button" accessibilityLabel={closeLabel ?? uiCopy(lang).close} testID="sheet-scrim" />
        </Animated.View>
        <Animated.View accessibilityViewIsModal style={{ maxHeight: height * 0.9, transform: [{ translateY }], opacity: panelOpacity }}>
          <View style={{ paddingBottom: Math.max(insets.bottom, 12) }} className={`shrink bg-pp-surface px-5 pt-2 shadow-pp-3 ${bold ? "rounded-tl-sheet-lg" : "rounded-t-sheet"}`}>
          <View {...pan.panHandlers}>
            <View className="mb-1 h-1 w-9 self-center rounded-full bg-pp-handle" />
            <View className="h-touch flex-row items-center justify-between">
              <Text variant="headline-md" accessibilityRole="header" numberOfLines={1} className="flex-1">
                {title}
              </Text>
              <Pressable
                onPress={close}
                accessibilityRole="button"
                accessibilityLabel={closeLabel ?? uiCopy(lang).close}
                className="-mr-3 h-touch w-touch items-center justify-center rounded-pp-md active:bg-pp-sunken"
                testID="sheet-close"
              >
                <X size={22} strokeWidth={1.75} color={colour("ink-muted")} />
              </Pressable>
            </View>
          </View>
          {children}
          </View>
        </Animated.View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({ fill: { flex: 1, justifyContent: "flex-end" } });

// ---- Drafts --------------------------------------------------------------------------------------------------------
// Kept in memory for the life of the app, by sheet name, so closing a sheet (or leaving the screen behind it) keeps
// what was typed. Not written to the phone's storage: a draft is gone after the app is fully closed.
const drafts = new Map<string, unknown>();

/**
 * `useState` that outlives the sheet. `const [form, setForm, clear] = useSheetDraft("add", blankForm)`.
 * Call `clear()` after a successful save so the next open starts fresh.
 */
export function useSheetDraft<T>(name: string, initial: T | (() => T)) {
  const [value, setValue] = useState<T>(() => (drafts.has(name) ? (drafts.get(name) as T) : typeof initial === "function" ? (initial as () => T)() : initial));
  const set = useCallback(
    (next: T | ((prev: T) => T)) =>
      setValue((prev) => {
        const v = typeof next === "function" ? (next as (p: T) => T)(prev) : next;
        drafts.set(name, v);
        return v;
      }),
    [name],
  );
  const clear = useCallback(() => {
    drafts.delete(name);
    setValue(typeof initial === "function" ? (initial as () => T)() : initial);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [name]);
  return [value, set, clear] as const;
}

/** For tests only. */
export const __clearAllDrafts = () => drafts.clear();
