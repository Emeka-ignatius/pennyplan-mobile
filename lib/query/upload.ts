import { apiBaseUrl } from "@/lib/api";
import { getToken, markExpired } from "@/lib/auth/session";

import { ApiProblem, authHeaders, SIGNUP_SOURCE, SIGNUP_SOURCE_HEADER } from "./api";

/**
 * The native twin of the web's `apiUpload`: sends a file (a voice note, a receipt photo) as multipart form data, for the
 * few endpoints the generated client cannot type (openapi-fetch does not build FormData bodies). Same rules as the shared
 * client in `api.ts`: the API's own address, the app's `x-signup-source` header, the sign-in header from `authHeaders()`,
 * no cache, a lost connection becomes an offline `ApiProblem`, and a 401 for the CURRENT token ends the session (the
 * outbox is never touched). Wrap each upload endpoint once in `lib/queries/<domain>.ts`; screens never call this.
 *
 * The app's fetch is Expo's (expo/fetch): a file goes in the form as a Blob, an expo-file-system `File`. Never the old React
 * Native `{ uri, name, type }` object: expo/fetch throws on it, and that reads as "no connection" (see lib/queries/capture.ts):
 *
 *   const form = new FormData();
 *   form.append("audio", new File(uri) as unknown as Blob, "note.m4a");
 *   await apiUpload<CaptureResponse>("/v1/capture/voice", form);
 *
 * Never log the form, the file or the headers.
 */
export async function apiUpload<T>(path: `/v1/${string}`, form: FormData): Promise<T> {
  const auth = await authHeaders();
  // No Content-Type: fetch writes the multipart boundary itself.
  const headers: Record<string, string> = { Accept: "application/json", [SIGNUP_SOURCE_HEADER]: SIGNUP_SOURCE, "Cache-Control": "no-store", ...auth };
  let response: Response;
  try {
    response = await globalThis.fetch(`${apiBaseUrl()}${path}`, { method: "POST", body: form, headers, credentials: "omit" });
  } catch {
    throw new ApiProblem({ status: 0, offline: true });
  }
  const body = (await response.json().catch(() => undefined)) as unknown;
  if (response.ok) return body as T;
  if (response.status === 401) {
    const token = getToken();
    if (token && auth.Authorization === `Bearer ${token}`) await markExpired();
  }
  const problem = (body ?? {}) as { code?: string; message?: string; details?: unknown };
  throw new ApiProblem({ status: response.status, code: problem.code, message: problem.message, details: problem.details });
}
