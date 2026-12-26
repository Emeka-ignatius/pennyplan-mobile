import type { components } from "@/lib/api/schema";
import { api, unwrap } from "@/lib/query/api";
import { apiUpload } from "@/lib/query/upload";

/**
 * The capture endpoints (the same as the web's `lib/queries/capture.ts`): words, a voice note or a receipt become a DRAFT
 * entry to check. Nothing is saved by these calls; the entry itself is always saved through the outbox
 * (`lib/offline-sync/outbox.ts` `createEntry`), and `confirmCapture` follows once it has reached the server.
 */
export type CaptureResponse = components["schemas"]["CaptureResponse"];

/** POST /v1/capture/text: turn words like "bus 300 yesterday" (or a pasted bank alert) into a draft entry. */
export const readText = (text: string) => unwrap(api.POST("/v1/capture/text", { body: { text } }));

/** POST /v1/capture/{id}/confirm: tell the server which entry a draft became, so the reader learns. Safe to repeat. */
export const confirmCapture = (captureId: string, entryId: string) => unwrap(api.POST("/v1/capture/{id}/confirm", { params: { path: { id: captureId } }, body: { entryId } }));

/** A file on the phone, as React Native's FormData takes it. */
export interface PhoneFile {
  uri: string;
  name: string;
  type: string;
}

const asFormFile = (file: PhoneFile) => file as unknown as Blob;

/**
 * POST /v1/capture/voice: a short recording becomes the same draft typed text gives, plus what was heard. Needs the
 * person's agreement to AI processing; the recording is not kept. (Not used by a screen yet: recording needs a native
 * microphone module the app does not have.)
 */
export const sendVoice = (audio: PhoneFile) => {
  const form = new FormData();
  form.append("audio", asFormFile(audio));
  return apiUpload<CaptureResponse>("/v1/capture/voice", form);
};

/**
 * POST /v1/capture/receipt: a photo (already shrunk on the phone) or a PDF of a receipt becomes the same draft. Needs the
 * person's agreement to AI processing; the file is not kept. (Not used by a screen yet: needs a camera / picker module.)
 */
export const sendReceipt = (photo: PhoneFile) => {
  const form = new FormData();
  form.append("image", asFormFile(photo));
  return apiUpload<CaptureResponse>("/v1/capture/receipt", form);
};
