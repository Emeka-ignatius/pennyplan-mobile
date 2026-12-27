/** What a permission answered, in the three states a screen treats differently. */
export type Allowed = "granted" | "denied" | "blocked";

interface Answer {
  granted: boolean;
  canAskAgain: boolean;
}

/**
 * Asks for a phone permission only when the person tapped the thing that needs it (the mic, Take a photo); never on
 * opening a screen. Already allowed: "granted" with no question. Android will not ask again (they said no twice, or turned
 * it off in Settings): "blocked", and the screen explains and offers the phone's settings. Otherwise the system question
 * is shown once; "denied" means they said no this time and may be asked on their next tap.
 */
export async function askOnTap(get: () => Promise<Answer>, request: () => Promise<Answer>): Promise<Allowed> {
  const now = await get();
  if (now.granted) return "granted";
  if (!now.canAskAgain) return "blocked";
  const answer = await request();
  if (answer.granted) return "granted";
  return answer.canAskAgain ? "denied" : "blocked";
}
