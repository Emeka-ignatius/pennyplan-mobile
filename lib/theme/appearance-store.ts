import { Appearance } from "react-native";

import { phoneKv, type PhoneKv } from "@/lib/widget/kv";

/**
 * Settings › Appearance (DESIGN.md: System · Light · Dark, following the phone by default). The choice is kept on this
 * phone only, in the small key-value store (not secure storage: it is not personal data), and stays across sign-out.
 *
 * This file must not import NativeWind: `bootAppearance()` runs from index.js before NativeWind first reads the colour
 * scheme, so a phone kept on Dark never draws a light frame. Changing the choice lives in `appearance.ts`.
 */
export type AppearanceChoice = "system" | "light" | "dark";

export const APPEARANCE_KEY = "pp.appearance";
export const APPEARANCE_CHOICES: readonly AppearanceChoice[] = ["system", "light", "dark"];

const isChoice = (value: unknown): value is AppearanceChoice => typeof value === "string" && (APPEARANCE_CHOICES as readonly string[]).includes(value);

/** The kept choice; "system" when none is kept or it can't be read. */
export function readAppearance(kv: PhoneKv = phoneKv): AppearanceChoice {
  const value = kv.get(APPEARANCE_KEY);
  return isChoice(value) ? value : "system";
}

/**
 * At start, before NativeWind loads: a kept Light or Dark becomes React Native's colour scheme straight away (synchronous),
 * so the first frame is already in that theme. "System" leaves the phone's own setting alone.
 */
export function bootAppearance(kv: PhoneKv = phoneKv): AppearanceChoice {
  const choice = readAppearance(kv);
  if (choice !== "system") {
    try {
      Appearance.setColorScheme(choice);
    } catch {
      // no Appearance module (a broken native side): the phone's own theme shows, which is fine
    }
  }
  return choice;
}
