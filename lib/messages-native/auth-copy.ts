import type { Lang } from "@/lib/messages/messages";

/**
 * Mobile-only words for sign-in, the session, the system screens and the app shell, which the web's
 * `lib/messages/sign-in-copy.ts` (checksum-locked) does not have. Each line is to move to the web's `lib/messages` and
 * come back through `pnpm shared:pull`. Same rules as `lib/messages`: plain, kind, no jargon, no blame
 * (auth-copy.test.ts). Sign-in is English only on the web too (nobody has chosen a language yet); the signed-in lines
 * have a Pidgin first pass that needs a native speaker's review.
 */
export interface AuthCopy {
  // sign in: the lead line without fingerprint or face (passkeys are not in app v1)
  signInLead: string;
  // check your email
  openEmailApp: string;
  noEmailApp: string;
  // signing in with no signal (Google, or opening a link)
  offlineSignIn: string;
  // the email link opened the browser instead of the app (App Links not verified on this phone)
  linkOpenedInBrowser: string;
  // the server could not send the email link (not the person's connection: never tell them to check it)
  linkServerTrouble: string;
  // signed in, but GET /v1/me could not be reached yet
  finishingTitle: string;
  finishingBody: string;
  finishingOffline: string;
  // "Please sign in" (title and body come from lib/messages `friendlyError` signIn)
  expiredUseEmail: (email: string) => string;
  // P5-SessionExpired's body and its card of entries waiting on the phone
  expiredBody: string;
  expiredWaitingTitle: (n: number) => string;
  expiredMore: (n: number) => string;
  // update required / available
  updateTitle: string;
  updateBody: string;
  updateKept: string;
  updateButton: string;
  updateAvailable: string;
  updateAction: string;
  // signing out with changes still on the phone
  signOutUnsentTitle: string;
  signOutUnsentBody: (n: number) => string;
  signOutConfirm: string;
  signOutStay: string;
  // the app shell
  loading: string;
  placeholder: (area: string) => string;
}

const plural = (n: number, one: string, many: string) => (n === 1 ? one : many);

const EN: AuthCopy = {
  signInLead: "Sign in with Google or an email link. No password to remember.",
  openEmailApp: "Open email app",
  noEmailApp: "We couldn't find an email app on this phone. Open your email in the browser, then tap the link there.",
  offlineSignIn: "No connection right now. Connect to the internet, then try again.",
  linkOpenedInBrowser: "That link opened in your browser. Ask for a new one here, then tap it on this phone.",
  linkServerTrouble: "We couldn't send the link just now. It's on our side, not your connection. Try again in a few minutes, or use Google.",
  finishingTitle: "Almost there",
  finishingBody: "You're signed in. We need a connection for a moment to open your diary.",
  finishingOffline: "No connection right now. Connect, then tap Try again.",
  expiredUseEmail: (email) => `Use ${email} so they stay in your diary.`,
  expiredBody: "You were signed out on this phone. Your entries waiting on this phone are kept.",
  expiredWaitingTitle: (n) => `${n} waiting to send · saved on this phone`,
  expiredMore: (n) => `and ${n} more. They send once you sign in.`,
  updateTitle: "A new version of PennyPlan is ready",
  updateBody: "This version can no longer send your entries. Update to keep logging and syncing.",
  updateKept: "Entries on this phone are kept. They send after you update.",
  updateButton: "Update on Play Store",
  updateAvailable: "A new version of PennyPlan is ready.",
  updateAction: "Update",
  signOutUnsentTitle: "Some entries haven't been sent yet",
  signOutUnsentBody: (n) =>
    `${n} ${plural(n, "change hasn't", "changes haven't")} reached your account yet. ${plural(n, "It stays", "They stay")} safe on this phone and ${plural(n, "sends", "send")} when you sign in again.`,
  signOutConfirm: "Sign out",
  signOutStay: "Stay signed in",
  loading: "Loading",
  placeholder: (area) => `${area} is on its way.`,
};

const PCM: AuthCopy = {
  ...EN,
  updateAvailable: "New PennyPlan don land.",
  updateAction: "Update am",
  signOutUnsentTitle: "Some entries never send yet",
  signOutUnsentBody: (n) => `${n} ${plural(n, "change", "changes")} never reach your account yet. ${plural(n, "E", "Dem")} dey safe for this phone and go send when you sign in again.`,
  signOutConfirm: "Sign out",
  signOutStay: "Stay inside",
  expiredBody: "You don comot for this phone. The entries wey dey wait for this phone still dey safe.",
  expiredWaitingTitle: (n) => `${n} dey wait to send · e dey this phone`,
  expiredMore: (n) => `and ${n} more. Dem go send once you sign in.`,
  linkServerTrouble: "We no fit send the link now. Na from our side, no be your network. Try again after some minutes, or use Google.",
  loading: "E dey load",
  placeholder: (area) => `${area} dey come.`,
};

export const authCopyEnglish: AuthCopy = EN;
export const authCopy = (lang: Lang): AuthCopy => (lang === "PCM" ? PCM : EN);
