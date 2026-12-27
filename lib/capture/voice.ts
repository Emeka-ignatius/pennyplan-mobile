import type { RecordingOptions } from "expo-audio";

import type { PhoneFile } from "@/lib/queries/capture";

/**
 * A voice note (the web's `app/app/_lib/voice.ts`, same limits): long enough to say "rice 4500 yesterday", short enough to
 * stay cheap. The API takes about 20 seconds (`MAX_AUDIO_BYTES` 1.5 MB) in webm, ogg, mp4/m4a, mp3 or wav.
 */
export const MAX_SECONDS = 20;
/** Anything shorter than this is a slip of the finger, not a sentence. */
export const MIN_SECONDS = 1;
/** Stay well clear of the API's 1.5 MB. At the settings below 20 seconds is about 80 KB, so this is only a safety net. */
export const MAX_VOICE_BYTES = 1_400_000;

/**
 * Speech, not music: AAC in an .m4a (MPEG-4) file, one channel, 16 kHz, 32 kbps. About 4 KB a second, so a 20-second
 * note is ~80 KB on 3G, and speech-to-text reads 16 kHz mono as well as anything bigger. The API sees `audio/mp4`.
 */
export const RECORDING_OPTIONS: RecordingOptions = {
  extension: ".m4a",
  sampleRate: 16_000,
  numberOfChannels: 1,
  bitRate: 32_000,
  isMeteringEnabled: false,
  android: { extension: ".m4a", outputFormat: "mpeg4", audioEncoder: "aac", sampleRate: 16_000, maxFileSize: MAX_VOICE_BYTES },
  // iOS later (spec): AAC in MPEG-4, medium quality.
  ios: { extension: ".m4a", outputFormat: "aac ", audioQuality: 64, sampleRate: 16_000, linearPCMBitDepth: 16, linearPCMIsBigEndian: false, linearPCMIsFloat: false },
  web: { mimeType: "audio/mp4", bitsPerSecond: 32_000 },
};

/** The recording as the upload takes it: the API checks both the type and the file's first bytes. */
export const voiceFile = (uri: string): PhoneFile => ({ uri, name: "note.m4a", type: "audio/mp4" });

export const isTooShort = (elapsedMs: number) => elapsedMs < MIN_SECONDS * 1000;

/** 7 -> "0:07" */
export function formatElapsed(totalSeconds: number): string {
  const s = Math.max(0, Math.floor(totalSeconds));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}
