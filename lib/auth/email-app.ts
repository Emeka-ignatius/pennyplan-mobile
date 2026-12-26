import * as IntentLauncher from "expo-intent-launcher";

/**
 * "Open email app": the phone's email inbox (Android's APP_EMAIL category), not a new message. Resolves false when the
 * phone has no email app, so the screen can say so. Never throws.
 */
export function openEmailApp(): Promise<boolean> {
  return new Promise((resolve) => {
    IntentLauncher.startActivityAsync("android.intent.action.MAIN", { category: "android.intent.category.APP_EMAIL" }).then(
      () => undefined,
      () => resolve(false),
    );
    // The call above only settles when the person comes back from the email app; once it has opened, that is a yes.
    setTimeout(() => resolve(true), 1500);
  });
}
