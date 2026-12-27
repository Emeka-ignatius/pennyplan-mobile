import type { ReactNode } from "react";
import { Image, View } from "react-native";

import { Button } from "@/components/ui/button";
import { Text } from "@/components/ui/text";
import { homeCopy } from "@/lib/messages/copy";
import type { Lang } from "@/lib/messages/messages";
import { captureCopy } from "@/lib/messages-native/capture-copy";
import type { CaptureProblem } from "@/lib/capture/problems";

import { CaptureNote } from "./capture-note";
import type { ReceiptPhase } from "./use-receipt";

export interface ReceiptTabProps {
  phase: ReceiptPhase;
  problem: CaptureProblem | null;
  preview: string | null;
  consent: ReactNode;
  onTake: () => void;
  onChoose: () => void;
  onTypeInstead: () => void;
  lang: Lang;
}

/**
 * Receipt (P2-AddReceipt): Take a photo (the one orange button) or Choose a photo, with the hint for a readable photo.
 * While it is read, the shrunk photo shows with "Reading your receipt…" and the promise that the photo is deleted. What
 * was read lands on the Confirm Card next; nothing is saved before Save.
 */
export function ReceiptTab({ phase, problem, preview, consent, onTake, onChoose, onTypeInstead, lang }: ReceiptTabProps) {
  const copy = homeCopy(lang);
  const words = captureCopy(lang);
  const reading = phase === "reading";
  const busy = phase !== "idle";
  return (
    <View className="mt-2.5">
      {preview ? (
        <View className="items-center">
          <Image source={{ uri: preview }} accessibilityLabel={copy.receiptAlt} resizeMode="contain" className="h-48 w-full rounded-pp-md border border-pp-outline bg-pp-sunken" testID="receipt-preview" />
        </View>
      ) : null}
      {reading ? (
        <View accessibilityLiveRegion="polite" className="mt-3 items-center" testID="receipt-reading">
          <Text variant="label-lg" className="text-center text-pp-brand">
            {copy.receiptReading}
          </Text>
          <Text variant="body-sm" className="mt-1 text-center text-pp-ink-muted">
            {words.photoNotKept}
          </Text>
        </View>
      ) : (
        <Text variant="body-md" className="text-center text-pp-ink-muted">
          {copy.receiptHint}
        </Text>
      )}
      {consent}
      {problem ? <CaptureNote problem={problem} lang={lang} onTypeInstead={onTypeInstead} /> : null}
      {!reading ? (
        <View className="mt-3 gap-2">
          <Button label={copy.receiptTake} disabled={busy} onPress={onTake} testID="receipt-take" />
          <Button label={words.choosePhoto} variant="secondary" disabled={busy} onPress={onChoose} testID="receipt-choose" />
        </View>
      ) : null}
    </View>
  );
}
