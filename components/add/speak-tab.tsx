import type { ReactNode } from "react";
import { Pressable, View } from "react-native";

import { Button } from "@/components/ui/button";
import { Mic } from "@/components/ui/icons";
import { Text } from "@/components/ui/text";
import { homeCopy } from "@/lib/messages/copy";
import type { Lang } from "@/lib/messages/messages";
import { captureCopy } from "@/lib/messages-native/capture-copy";
import type { CaptureProblem } from "@/lib/capture/problems";
import { formatElapsed, MAX_SECONDS } from "@/lib/capture/voice";
import { usePalette } from "@/theme/palette";

import { CaptureNote } from "./capture-note";
import type { SpeakPhase } from "./use-speak";

/** The bars drawn under the sheet's tabs (P2-AddSpeak): fixed heights, filled orange as the 20 seconds pass. Not a live waveform. */
const BARS = [10, 18, 30, 22, 40, 28, 14, 34, 44, 26, 16, 38, 24, 12, 30, 20, 36, 18, 10, 22, 32, 16, 26, 12];

/** How much of the 20 seconds is used, drawn as bars. It only changes while recording; nothing moves on an idle screen. */
function TimeBars({ seconds }: { seconds: number }) {
  const filled = Math.round((Math.min(seconds, MAX_SECONDS) / MAX_SECONDS) * BARS.length);
  return (
    <View accessible={false} importantForAccessibility="no-hide-descendants" className="h-12 flex-row items-center justify-center gap-1" testID="speak-bars">
      {BARS.map((h, i) => (
        <View key={i} className={`w-1 rounded-full ${i < filled ? "bg-pp-brand" : "bg-pp-outline-strong dark:bg-pp-handle"}`} style={{ height: i < filled ? h : 6 }} />
      ))}
    </View>
  );
}

export interface SpeakTabProps {
  phase: SpeakPhase;
  seconds: number;
  problem: CaptureProblem | null;
  /** the AI question, when it is being asked */
  consent: ReactNode;
  onToggle: () => void;
  onCancel: () => void;
  onTypeInstead: () => void;
  lang: Lang;
}

/**
 * Speak (P2-AddSpeak, DESIGN.md "Quick-add sheet"): the 96 px orange mic. Tap to start, tap (or Done) to finish, Cancel to
 * throw it away; it stops by itself at 0:20. A calm line says what is happening, with the time. What was heard shows on the
 * Confirm Card next, never saved before Save.
 */
export function SpeakTab({ phase, seconds, problem, consent, onToggle, onCancel, onTypeInstead, lang }: SpeakTabProps) {
  const { colour } = usePalette();
  const copy = homeCopy(lang);
  const words = captureCopy(lang);
  const recording = phase === "recording";
  const reading = phase === "reading";
  const status = reading ? copy.readingVoice : recording ? copy.listening(formatElapsed(seconds)) : problem || phase === "starting" ? "" : words.speakIdle;

  return (
    <View className="mt-2.5 items-center">
      {recording ? <TimeBars seconds={seconds} /> : null}
      <View className={`mt-3 rounded-full p-2 ${recording ? "bg-pp-brand-container" : ""}`}>
        <Pressable
          onPress={onToggle}
          disabled={reading || phase === "starting"}
          accessibilityRole="button"
          accessibilityLabel={recording ? words.speakStop : words.speakStart}
          accessibilityState={{ selected: recording, busy: reading, disabled: reading || phase === "starting" }}
          className={`h-24 w-24 items-center justify-center rounded-full bg-pp-brand active:bg-pp-brand-pressed ${reading || phase === "starting" ? "opacity-60" : ""}`}
          testID="speak-mic"
        >
          <Mic size={40} strokeWidth={1.75} color={colour("on-brand")} />
        </Pressable>
      </View>
      <Text variant="body-md" className="mt-4 min-h-6 text-center text-pp-ink-muted" accessibilityLiveRegion="polite" tabular testID="speak-status">
        {status}
      </Text>
      {recording ? (
        <View className="mt-2 w-full">
          <Button label={copy.speakDone} onPress={onToggle} testID="speak-done" />
          <Button label={words.cancel} variant="ghost" onPress={onCancel} className="mt-1" testID="speak-cancel" />
        </View>
      ) : null}
      {consent}
      {problem ? (
        <View className="w-full">
          <CaptureNote problem={problem} lang={lang} onTypeInstead={onTypeInstead} />
        </View>
      ) : null}
      <Text variant="body-sm" className="mt-3 text-center text-pp-ink-subtle">
        {words.recordingNotKept}
      </Text>
    </View>
  );
}
