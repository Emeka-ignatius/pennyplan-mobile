import { File } from "expo-file-system";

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

/** A file on the phone: where it is, and the name and type it is sent with. */
export interface PhoneFile {
  uri: string;
  name: string;
  type: string;
}

/**
 * The app's fetch is Expo's (expo/fetch), which only takes Blobs in a form: the old React Native `{ uri, name, type }` part
 * throws "Unsupported FormDataPart implementation", which read as "no connection" on a real phone (Dec 2026). expo-file-system's
 * `File` is a Blob read from the phone's storage; its type comes from the file's extension (.m4a, .jpg).
 */
const appendFile = (form: FormData, field: string, file: PhoneFile) => form.append(field, new File(file.uri) as unknown as Blob, file.name);

/**
 * POST /v1/capture/voice: a short recording becomes the same draft typed text gives, plus what was heard. Needs the
 * person's agreement to AI processing; the recording is not kept.
 */
export const sendVoice = (audio: PhoneFile) => {
  const form = new FormData();
  appendFile(form, "audio", audio);
  return apiUpload<CaptureResponse>("/v1/capture/voice", form);
};

/**
 * POST /v1/capture/receipt: a photo (already shrunk on the phone) or a PDF of a receipt becomes the same draft. Needs the
 * person's agreement to AI processing; the file is not kept.
 */
export const sendReceipt = (photo: PhoneFile) => {
  const form = new FormData();
  appendFile(form, "image", photo);
  return apiUpload<CaptureResponse>("/v1/capture/receipt", form);
};
