import { getCameraPermissionsAsync, launchCameraAsync, launchImageLibraryAsync, requestCameraPermissionsAsync, type ImagePickerOptions, type ImagePickerResult } from "expo-image-picker";
import { useCallback, useEffect, useRef, useState } from "react";

import type { Lang } from "@/lib/messages/messages";
import { askOnTap } from "@/lib/capture/permission";
import { PhotoError, shrinkPhoto } from "@/lib/capture/photo";
import { problemFromKind, problemFromUpload, withWait, type CaptureProblem } from "@/lib/capture/problems";
import { removeTemp } from "@/lib/capture/temp-files";
import { sendReceipt, type CaptureResponse } from "@/lib/queries/capture";

/** How long to wait for a receipt to be read (upload on 3G, then the vision model). */
export const RECEIPT_WAIT_MS = 45_000;

/**
 * What the camera and the picker are asked for: one photo, no editing step, no location or other EXIF data, nothing in
 * memory as text. The picker's own quality is kept high: the photo is shrunk once, by `shrinkPhoto`.
 */
export const PICK_OPTIONS: ImagePickerOptions = { mediaTypes: ["images"], allowsEditing: false, allowsMultipleSelection: false, exif: false, base64: false, quality: 1 };

export type ReceiptPhase = "idle" | "opening" | "reading";

/**
 * A photo of a receipt (the web's `useReceiptCapture`): taken or chosen, shrunk on the phone, sent to be read and handed
 * back as the same draft typing gives. Camera permission only from the "Take a photo" tap; the phone's photo picker needs
 * none. The AI question (once) first. No signal: said before opening the camera. Every temporary file (the camera's
 * photo, its shrunk copy) is deleted after the read, whatever happened. Nothing here saves an entry.
 */
export function useReceipt({ lang, online, ensureConsent, onCapture }: { lang: Lang; online: boolean | null; ensureConsent: () => Promise<boolean>; onCapture: (capture: CaptureResponse) => void }) {
  const [phase, setPhaseState] = useState<ReceiptPhase>("idle");
  const [problem, setProblem] = useState<CaptureProblem | null>(null);
  /** the shrunk photo, shown while it is read */
  const [preview, setPreview] = useState<string | null>(null);
  const phaseRef = useRef<ReceiptPhase>("idle");
  const alive = useRef(true);
  const onCaptureRef = useRef(onCapture);
  // the newest handler (it reads the sheet's current choices), kept after each render, never during it
  useEffect(() => {
    onCaptureRef.current = onCapture;
  });

  const setPhase = (next: ReceiptPhase) => {
    phaseRef.current = next;
    if (alive.current) setPhaseState(next);
  };

  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);

  const pick = useCallback(
    async (from: "camera" | "library") => {
      if (phaseRef.current !== "idle") return;
      setProblem(null);
      if (online === false) return setProblem({ kind: "offline" });
      setPhase("opening");
      let result: ImagePickerResult;
      try {
        if (!(await ensureConsent())) return setPhase("idle");
        if (from === "camera") {
          const allowed = await askOnTap(getCameraPermissionsAsync, requestCameraPermissionsAsync);
          if (allowed !== "granted") {
            setPhase("idle");
            if (alive.current) setProblem({ kind: allowed === "blocked" ? "camera-off" : "camera-ask" });
            return;
          }
          result = await launchCameraAsync(PICK_OPTIONS);
        } else {
          result = await launchImageLibraryAsync(PICK_OPTIONS);
        }
      } catch {
        setPhase("idle");
        if (alive.current) setProblem(from === "camera" ? { kind: "camera-trouble" } : problemFromKind("photoNotAPhoto", lang));
        return;
      }
      const asset = result.canceled ? null : result.assets?.[0];
      if (!asset) return setPhase("idle"); // they closed the camera or the picker: a choice, not a problem
      if (!alive.current) return removeTemp(asset.uri);

      setPhase("reading");
      let photo: Awaited<ReturnType<typeof shrinkPhoto>>;
      try {
        photo = await shrinkPhoto(asset);
      } catch (error) {
        setPhase("idle");
        if (alive.current) setProblem(problemFromKind(error instanceof PhotoError && error.kind === "too-big" ? "photoTooBig" : "photoNotAPhoto", lang));
        return;
      }
      if (alive.current) setPreview(photo.uri);
      try {
        const capture = await withWait(sendReceipt({ uri: photo.uri, name: photo.name, type: photo.type }), RECEIPT_WAIT_MS);
        if (!alive.current) return; // the sheet closed while it was read: nothing is kept
        setPhase("idle");
        setPreview(null);
        onCaptureRef.current(capture);
      } catch (error) {
        setPhase("idle");
        if (alive.current) {
          setPreview(null);
          setProblem(problemFromUpload(error, lang));
        }
      } finally {
        removeTemp(photo.uri); // the photo is never kept, here or on the server
      }
    },
    [online, ensureConsent, lang],
  );

  return { phase, problem, setProblem, preview, take: () => void pick("camera"), choose: () => void pick("library") };
}
