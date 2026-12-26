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
 * On a phone a file goes in the form as `{ uri, name, type }` (React Native's FormData reads the file itself):
 *
 *   const form = new FormData();
 *   form.append("audio", { uri, name: "note.m4a", type: "audio/mp4" } as unknown as Blob);
 *   await apiUpload<CaptureResponse>("/v1/capture/voice", form);
 *
 * Never log the form, the file or the headers.
 */
export async function apiUpload<T>(path: `/v1/${string}`, form: FormData): Promise<T> {
  const auth = await authHeaders();
  // No Content-Type: fetch writes the multipart boundary itself.
  const headers: Record<string, string> = { Accept: "application/json", [SIGNUP_SOURCE_HEADER]: SIGNUP_SOURCE, ...auth };
  let response: Response;
  try {
    response = await globalThis.fetch(`${apiBaseUrl()}${path}`, { method: "POST", body: form, headers, cache: "no-store" });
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
