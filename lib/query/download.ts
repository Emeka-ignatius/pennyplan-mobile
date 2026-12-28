import { Directory } from "expo-file-system";

import { apiBaseUrl } from "@/lib/api";
import { getToken, markExpired } from "@/lib/auth/session";
import { ApiProblem, authHeaders, SIGNUP_SOURCE, SIGNUP_SOURCE_HEADER } from "@/lib/query/api";

/**
 * The native twin of the web's `apiDownload` (lib/query/api.ts there): fetches a file the API sends (a CSV, a JSON copy)
 * with the same headers as every other call, and the same error shape (`ApiProblem`, `offline: true` with no signal).
 * A 401 for the current token ends the session exactly as `appHeadersMiddleware` does. The file never touches a log.
 */
export interface DownloadedFile {
  bytes: Uint8Array;
  filename: string;
  mimeType: string;
}

export async function downloadFile(path: `/v1/${string}`): Promise<DownloadedFile> {
  const headers: Record<string, string> = { [SIGNUP_SOURCE_HEADER]: SIGNUP_SOURCE, "Cache-Control": "no-store", ...(await authHeaders()) };
  let response: Response;
  try {
    response = await globalThis.fetch(`${apiBaseUrl()}${path}`, { headers, credentials: "omit" });
  } catch {
    throw new ApiProblem({ status: 0, offline: true });
  }
  if (!response.ok) {
    if (response.status === 401) {
      const token = getToken();
      if (token && headers.Authorization === `Bearer ${token}`) await markExpired();
    }
    const body = (await response.json().catch(() => ({}))) as { code?: string; message?: string; details?: unknown };
    throw new ApiProblem({ status: response.status, code: body.code, message: body.message, details: body.details });
  }
  const named = /filename="?([^";]+)"?/i.exec(response.headers.get("content-disposition") ?? "")?.[1];
  const fallback = path.split("?")[0].split("/").pop() ?? "download";
  const mimeType = (response.headers.get("content-type") ?? "application/octet-stream").split(";")[0].trim();
  return { bytes: new Uint8Array(await response.arrayBuffer()), filename: named ?? fallback, mimeType };
}

/** The phone doors `saveToPhone` uses, replaceable in tests. */
export interface SaveDeps {
  /** Android's own folder picker (Storage Access Framework). Rejects when the person closes it. */
  pickFolder: () => Promise<Directory>;
}

const REAL: SaveDeps = { pickFolder: () => Directory.pickDirectoryAsync() };

/**
 * Keeps a downloaded file where the person chooses (Downloads, Drive, …) with Android's own folder picker, through
 * `expo-file-system` alone (no sharing module needed). "cancelled" when they closed the picker: that is a choice, not a
 * problem, so the screen says nothing.
 */
export async function saveToPhone(file: DownloadedFile, deps: SaveDeps = REAL): Promise<"saved" | "cancelled"> {
  let folder: Directory;
  try {
    folder = await deps.pickFolder();
  } catch {
    return "cancelled";
  }
  const target = folder.createFile(file.filename, file.mimeType);
  await target.write(file.bytes);
  return "saved";
}
