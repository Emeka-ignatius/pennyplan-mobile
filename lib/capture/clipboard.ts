import { getStringAsync } from "expo-clipboard";

/** The API's limit for one message (the same as quick add's `MAX_CHARS`). */
const MAX_CHARS = 500;

export type Pasted = { kind: "text"; text: string } | { kind: "empty" } | { kind: "blocked" };

/**
 * Reads the clipboard's text, ONLY when the person tapped Paste (never on opening a screen, never in the background).
 * Empty or not text (a picture): "empty". The phone would not give it: "blocked" (the screen says how to paste by hand).
 * The text is never logged.
 */
export async function readClipboard(): Promise<Pasted> {
  try {
    const text = (await getStringAsync()).trim().slice(0, MAX_CHARS);
    return text ? { kind: "text", text } : { kind: "empty" };
  } catch {
    return { kind: "blocked" };
  }
}
