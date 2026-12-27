import { Linking, View } from "react-native";

import { Button } from "@/components/ui/button";
import { Text } from "@/components/ui/text";
import type { Lang } from "@/lib/messages/messages";
import { captureCopy } from "@/lib/messages-native/capture-copy";
import type { CaptureProblem } from "@/lib/capture/problems";

import { SheetNote } from "./parts";

/**
 * A Speak or Receipt problem, calm and amber (never red): what happened, then what to do. A permission Android won't ask
 * for again offers the phone's settings; every problem offers Type, so the person can always log the spend.
 */
export function CaptureNote({ problem, lang, onTypeInstead }: { problem: CaptureProblem; lang: Lang; onTypeInstead: () => void }) {
  const words = captureCopy(lang);
  const lines: Record<Exclude<CaptureProblem["kind"], "message" | "consent">, string> = {
    offline: words.offlineRead,
    slow: words.slowRead,
    "mic-ask": words.micAsk,
    "mic-off": words.micOff,
    "camera-ask": words.cameraAsk,
    "camera-off": words.cameraOff,
    "mic-trouble": words.micTrouble,
    "camera-trouble": words.cameraTrouble,
  };
  if (problem.kind === "consent") return null; // the AI question shows instead
  const settings = problem.kind === "mic-off" || problem.kind === "camera-off";
  return (
    <SheetNote testID={`capture-problem-${problem.kind}`}>
      {problem.kind === "message" ? (
        <View>
          <Text variant="label-md" className="text-pp-ink">
            {problem.title}
          </Text>
          <Text variant="body-sm" className="text-pp-ink">
            {problem.body}
          </Text>
        </View>
      ) : (
        <Text variant="body-sm" className="text-pp-ink">
          {lines[problem.kind]}
        </Text>
      )}
      {settings ? <Button label={words.openSettings} variant="secondary" onPress={() => void Linking.openSettings().catch(() => undefined)} className="mt-2" testID="capture-open-settings" /> : null}
      <Button label={words.typeInstead} variant="ghost" onPress={onTypeInstead} className="mt-1" testID="capture-type-instead" />
    </SheetNote>
  );
}
