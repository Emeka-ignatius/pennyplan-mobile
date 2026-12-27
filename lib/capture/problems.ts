import { friendlyError, kindWords, type Lang } from "@/lib/messages/messages";
import { ApiProblem } from "@/lib/query/api-problem";

/**
 * What went wrong with a voice note or a receipt, in the few kinds the sheet answers differently. Every kind keeps the
 * person able to type instead, and none leaves anything half-saved: a capture only fills the Confirm Card.
 */
export type CaptureProblem =
  | { kind: "offline" }
  | { kind: "slow" }
  | { kind: "consent" }
  | { kind: "mic-ask" }
  | { kind: "mic-off" }
  | { kind: "camera-ask" }
  | { kind: "camera-off" }
  | { kind: "mic-trouble" }
  | { kind: "camera-trouble" }
  | { kind: "message"; title: string; body: string };

/** The read took longer than the sheet waits (`withWait`). */
export class SlowRead extends Error {
  constructor() {
    super("slow");
    this.name = "SlowRead";
  }
}

/** Waits for `promise` at most `ms`; then rejects with `SlowRead`. The timer never outlives the wait. */
export function withWait<T>(promise: Promise<T>, ms: number): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(new SlowRead()), ms);
    promise.then(
      (v) => {
        clearTimeout(timer);
        resolve(v);
      },
      (e) => {
        clearTimeout(timer);
        reject(e);
      },
    );
  });
}

const reasonOf = (error: unknown): unknown => {
  const details = error instanceof ApiProblem ? error.details : undefined;
  return typeof details === "object" && details !== null && !Array.isArray(details) ? (details as { reason?: unknown }).reason : undefined;
};

/** An upload's failure as a problem. The API's own reasons (nothing heard, today's limit, unreadable receipt) keep their catalogue words. */
export function problemFromUpload(error: unknown, lang: Lang): CaptureProblem {
  if (error instanceof SlowRead) return { kind: "slow" };
  if ((error instanceof ApiProblem && error.offline) || error instanceof TypeError) return { kind: "offline" };
  if (reasonOf(error) === "CONSENT_REQUIRED") return { kind: "consent" };
  const { title, body } = friendlyError(error, lang);
  return { kind: "message", title, body };
}

/** A problem the phone found itself (a too-short note, a photo it can't use). */
export function problemFromKind(key: "micTooShort" | "photoNotAPhoto" | "photoTooBig", lang: Lang): CaptureProblem {
  const { title, body } = kindWords(key, lang);
  return { kind: "message", title, body };
}
