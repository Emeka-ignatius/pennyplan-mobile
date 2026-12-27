import { getRecordingPermissionsAsync, requestRecordingPermissionsAsync, setAudioModeAsync, useAudioRecorder } from "expo-audio";
import { useCallback, useEffect, useRef, useState } from "react";
import { AppState } from "react-native";

import type { Lang } from "@/lib/messages/messages";
import { askOnTap } from "@/lib/capture/permission";
import { problemFromKind, problemFromUpload, withWait, type CaptureProblem } from "@/lib/capture/problems";
import { removeTemp } from "@/lib/capture/temp-files";
import { isTooShort, MAX_SECONDS, RECORDING_OPTIONS, voiceFile } from "@/lib/capture/voice";
import { sendVoice, type CaptureResponse } from "@/lib/queries/capture";

export type SpeakPhase = "idle" | "starting" | "recording" | "reading";

/** How long to wait for a voice note to be read (upload on 3G, speech to text, then the reader). */
export const VOICE_WAIT_MS = 30_000;
/** How often the timer on screen moves. */
const TICK_MS = 250;

/**
 * One tap to start, one tap to finish (the web's `useSpeakCapture`, the same rules): records a short voice note, sends it to
 * be read and hands the reading to `onCapture`. Stops by itself at 20 seconds. Microphone permission is asked only from
 * the tap; the AI question (once) before the first recording. No signal: says so before recording (the network is a hint;
 * an upload that can't get through says so too). The recording is a temporary file, deleted after the read, on Cancel,
 * on a too-short note, when the app goes to the background and when the sheet closes. Nothing here saves an entry.
 */
export function useSpeak({ lang, online, ensureConsent, onCapture }: { lang: Lang; online: boolean | null; ensureConsent: () => Promise<boolean>; onCapture: (capture: CaptureResponse) => void }) {
  const recorder = useAudioRecorder(RECORDING_OPTIONS);
  const [phase, setPhaseState] = useState<SpeakPhase>("idle");
  const [seconds, setSeconds] = useState(0);
  const [problem, setProblem] = useState<CaptureProblem | null>(null);
  const phaseRef = useRef<SpeakPhase>("idle");
  const startedAt = useRef(0);
  const timer = useRef<ReturnType<typeof setInterval> | null>(null);
  const fileUri = useRef<string | null>(null);
  const alive = useRef(true);
  const onCaptureRef = useRef(onCapture);
  // the newest handler (it reads the sheet's current choices), kept after each render, never during it
  useEffect(() => {
    onCaptureRef.current = onCapture;
  });

  const setPhase = (next: SpeakPhase) => {
    phaseRef.current = next;
    if (alive.current) setPhaseState(next);
  };

  const stopTimer = () => {
    if (timer.current) clearInterval(timer.current);
    timer.current = null;
  };

  /** Ends the recording and lets go of the microphone. Returns the file, if one was made. */
  const stopRecorder = useCallback(async (): Promise<string | null> => {
    stopTimer();
    try {
      await recorder.stop();
    } catch {
      // already stopped (the size limit, or the system took the microphone)
    }
    void setAudioModeAsync({ allowsRecording: false }).catch(() => undefined);
    let uri: string | null = fileUri.current;
    try {
      uri = recorder.uri ?? uri;
    } catch {
      // the recorder was already let go (the sheet closed)
    }
    fileUri.current = null;
    return uri;
  }, [recorder]);

  /** Done (or the 20 seconds ran out): send it to be read. */
  const finish = useCallback(async () => {
    if (phaseRef.current !== "recording") return;
    const elapsed = Date.now() - startedAt.current;
    setPhase("reading");
    const uri = await stopRecorder();
    if (!uri || isTooShort(elapsed)) {
      removeTemp(uri);
      setPhase("idle");
      if (alive.current) setProblem(problemFromKind("micTooShort", lang));
      return;
    }
    try {
      const capture = await withWait(sendVoice(voiceFile(uri)), VOICE_WAIT_MS);
      if (!alive.current) return; // the sheet closed while it was read: nothing is kept
      setPhase("idle");
      onCaptureRef.current(capture);
    } catch (error) {
      setPhase("idle");
      if (alive.current) setProblem(problemFromUpload(error, lang));
    } finally {
      removeTemp(uri); // the recording is never kept, whatever happened
    }
  }, [lang, stopRecorder]);

  /** Stop and throw the recording away. */
  const cancel = useCallback(async () => {
    if (phaseRef.current !== "recording") return;
    setPhase("idle");
    removeTemp(await stopRecorder());
    if (alive.current) setSeconds(0);
  }, [stopRecorder]);

  const start = useCallback(async () => {
    if (phaseRef.current !== "idle") return;
    setProblem(null);
    if (online === false) return setProblem({ kind: "offline" });
    setPhase("starting");
    try {
      if (!(await ensureConsent())) return setPhase("idle");
      const allowed = await askOnTap(getRecordingPermissionsAsync, requestRecordingPermissionsAsync);
      if (!alive.current) return;
      if (allowed !== "granted") {
        setPhase("idle");
        return setProblem({ kind: allowed === "blocked" ? "mic-off" : "mic-ask" });
      }
      await setAudioModeAsync({ allowsRecording: true, playsInSilentMode: true });
      await recorder.prepareToRecordAsync();
      fileUri.current = recorder.uri;
      if (!alive.current) {
        removeTemp(await stopRecorder());
        return;
      }
      recorder.record();
      startedAt.current = Date.now();
      setSeconds(0);
      setPhase("recording");
      timer.current = setInterval(() => {
        const ms = Date.now() - startedAt.current;
        if (alive.current) setSeconds(Math.min(MAX_SECONDS, Math.floor(ms / 1000)));
        if (ms >= MAX_SECONDS * 1000) void finish();
      }, TICK_MS);
    } catch {
      removeTemp(await stopRecorder());
      setPhase("idle");
      if (alive.current) setProblem({ kind: "mic-trouble" });
    }
  }, [online, ensureConsent, recorder, stopRecorder, finish]);

  /** The mic button: start, or finish when recording. */
  const toggle = useCallback(() => {
    if (phaseRef.current === "recording") return void finish();
    return void start();
  }, [finish, start]);

  // The app went to the background mid-recording (a call, the home button): stop and throw it away, never record unseen.
  useEffect(() => {
    const sub = AppState.addEventListener("change", (next) => {
      if (next !== "active") void cancel();
    });
    return () => sub.remove();
  }, [cancel]);

  // The sheet closed: let go of the microphone and delete the file. A read still going is ignored when it answers.
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
      stopTimer();
      if (phaseRef.current === "recording" || phaseRef.current === "starting") {
        phaseRef.current = "idle";
        void stopRecorder().then((uri) => removeTemp(uri));
      }
    };
  }, [stopRecorder]);

  return { phase, seconds, problem, setProblem, toggle, cancel };
}
