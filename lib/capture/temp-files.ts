import { File, Paths } from "expo-file-system";

/**
 * Temporary files the capture made (a recording, a photo from the camera or picker, its shrunk copy). Only files inside the
 * app's own cache folder are ever removed: a URI from anywhere else is left alone. Never throws, never logs the path.
 */
export function isInAppCache(uri: string | null | undefined): uri is string {
  if (!uri) return false;
  const cache = Paths.cache.uri;
  return Boolean(cache) && uri.startsWith(cache) && !uri.includes("..");
}

/** Deletes each temporary file that is still there. Safe to call twice and with nulls. */
export function removeTemp(...uris: (string | null | undefined)[]): void {
  for (const uri of new Set(uris)) {
    if (!isInAppCache(uri)) continue;
    try {
      const file = new File(uri);
      if (file.exists) file.delete();
    } catch {
      // already gone, or the system cleared the cache first: nothing to do
    }
  }
}

/** The file's size in bytes, or null when it can't be told. */
export function fileSize(uri: string): number | null {
  try {
    const size = new File(uri).size;
    return typeof size === "number" ? size : null;
  } catch {
    return null;
  }
}
