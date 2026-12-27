import { ImageManipulator, SaveFormat } from "expo-image-manipulator";

import type { PhoneFile } from "@/lib/queries/capture";

import { fileSize, removeTemp } from "./temp-files";

/**
 * A receipt photo is shrunk on the phone before it is sent (the web's `receipt-photo.ts`): less data to pay for on 3G, a
 * faster read, and under the API's 3 MB. A receipt stays readable at a long side of 1600 px; JPEG at 0.7 makes that
 * about 200–450 KB. If a busy photo is still too big, it is tried once more smaller.
 */
export const MAX_SIDE = 1600;
export const JPEG_QUALITY = 0.7;
/** The second, smaller try. */
export const SMALL_SIDE = 1200;
export const SMALL_QUALITY = 0.55;
/** The API refuses anything over 3 MB; stay clear of it (the web uses the same margin). */
export const MAX_UPLOAD_BYTES = 2_800_000;

export class PhotoError extends Error {
  constructor(readonly kind: "not-a-photo" | "too-big") {
    super(kind);
    this.name = "PhotoError";
  }
}

/** The size to draw: the same shape, the long side at most `max`, never made bigger. Only the long side is given (the other follows). */
export function resizeFor(width: number, height: number, max: number = MAX_SIDE): { width: number } | { height: number } | null {
  if (!(width > 0) || !(height > 0)) return { width: max }; // size unknown: assume a big photo, landscape
  if (Math.max(width, height) <= max) return null;
  return width >= height ? { width: max } : { height: max };
}

async function draw(uri: string, width: number, height: number, max: number, compress: number): Promise<string> {
  const context = ImageManipulator.manipulate(uri);
  const size = resizeFor(width, height, max);
  if (size) context.resize(size);
  const image = await context.renderAsync();
  try {
    const saved = await image.saveAsync({ compress, format: SaveFormat.JPEG });
    return saved.uri;
  } finally {
    image.release();
    context.release();
  }
}

/**
 * The photo to send: always redrawn as a JPEG (a PNG screenshot, a HEIC from an iPhone and a 12 MB camera photo all come
 * out small and in a kind the API takes). The original from the camera or picker is removed as soon as it is redrawn;
 * a copy that ends up too big is removed too. The caller removes the returned file after the upload.
 */
export async function shrinkPhoto(asset: { uri: string; width: number; height: number }): Promise<PhoneFile & { size: number | null }> {
  let first: string;
  try {
    first = await draw(asset.uri, asset.width, asset.height, MAX_SIDE, JPEG_QUALITY);
  } catch {
    removeTemp(asset.uri);
    throw new PhotoError("not-a-photo");
  }
  let size = fileSize(first);
  let uri = first;
  if (size !== null && size > MAX_UPLOAD_BYTES) {
    removeTemp(first);
    try {
      uri = await draw(asset.uri, asset.width, asset.height, SMALL_SIDE, SMALL_QUALITY);
    } catch {
      removeTemp(asset.uri);
      throw new PhotoError("not-a-photo");
    }
    size = fileSize(uri);
    if (size !== null && size > MAX_UPLOAD_BYTES) {
      removeTemp(uri, asset.uri);
      throw new PhotoError("too-big");
    }
  }
  removeTemp(asset.uri);
  return { uri, name: "receipt.jpg", type: "image/jpeg", size };
}
