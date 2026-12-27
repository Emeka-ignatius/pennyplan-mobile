import { useQueryClient } from "@tanstack/react-query";
import { router, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { Linking, View } from "react-native";

import { Logo } from "@/components/pp/app-header";
import { StageScreen } from "@/components/pp/stage-screen";
import { GoogleMark } from "@/components/shell/google-mark";
import { Notice } from "@/components/shell/notice";
import { Button } from "@/components/ui/button";
import type { LucideIcon } from "@/components/ui/icons";
import { Text } from "@/components/ui/text";
import { TextField } from "@/components/ui/text-field";
import { webUrl } from "@/lib/auth/config";
import { looksLikeEmail, sendEmailLink, signInWithGoogle } from "@/lib/auth/sign-in";
import { signInCopy as copy } from "@/lib/messages/sign-in-copy";
import { authCopyEnglish as native } from "@/lib/messages-native/auth-copy";

type Problem = "needEmail" | "linkNotSent" | "linkServerTrouble" | "linkTooMany" | "googleNotOpened" | "offline" | "browser" | "linkExpired";

const PROBLEM_WORDS: Record<Problem, string> = {
  needEmail: copy.needEmail,
  linkNotSent: copy.linkNotSent,
  linkServerTrouble: native.linkServerTrouble,
  linkTooMany: copy.linkTooMany,
  googleNotOpened: copy.googleNotOpened,
  offline: native.offlineSignIn,
  browser: native.linkOpenedInBrowser,
  linkExpired: copy.linkExpired,
};

/** The Google "G" where the Button expects an icon (it is drawn at its own size; the Button's size and colour don't apply). */
const GoogleIcon = (() => <GoogleMark />) as unknown as LucideIcon;

/**
 * P1-SignIn. Google (the phone's own account sheet) or a one-time email link. What the person typed stays in the box
 * through every problem, and when they come back from "Check your email" to use a different address.
 */
export default function SignIn() {
  const queryClient = useQueryClient();
  const { notice } = useLocalSearchParams<{ notice?: string }>();
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState<"google" | "email" | null>(null);
  const [problem, setProblem] = useState<Problem | null>(notice === "browser" ? "browser" : notice === "expired" ? "linkExpired" : null);

  async function google() {
    setProblem(null);
    setBusy("google");
    try {
      const outcome = await signInWithGoogle(queryClient);
      if (outcome.ok) return; // the gate moves on by itself
      // Closing Google's sheet is a choice, not a problem: nothing is said.
      if (outcome.reason === "offline") setProblem("offline");
      else if (outcome.reason === "too-many") setProblem("linkTooMany");
      else if (outcome.reason === "unavailable") setProblem("googleNotOpened");
    } finally {
      setBusy(null);
    }
  }

  async function sendLink() {
    setProblem(null);
    const address = email.trim();
    if (!looksLikeEmail(address)) return setProblem("needEmail");
    setBusy("email");
    try {
      const outcome = await sendEmailLink(address);
      if (outcome.ok) router.push({ pathname: "/sign-in/check-email", params: { email: address } });
      else setProblem(outcome.reason === "too-many" ? "linkTooMany" : outcome.reason === "offline" ? "offline" : "linkServerTrouble");
    } finally {
      setBusy(null);
    }
  }

  const site = webUrl();
  const emailProblem = problem === "needEmail";

  return (
    <StageScreen
      footer={
        <Text variant="body-sm" className="text-center text-pp-outline-strong">
          {copy.trust}
        </Text>
      }
    >
      <View className="h-8 justify-center">
        <Logo onDark />
      </View>

      <Preview />

      <Text variant="headline-lg" weight="extrabold" accessibilityRole="header" className="mt-4 text-pp-on-hero">
        {copy.headline}
      </Text>
      {/* Google or an email link only: passkeys are not in the app's first version (owner decision D8). */}
      <Text variant="body-md" className="mt-2.5 text-pp-outline-strong">
        {native.signInLead}
      </Text>

      <Button
        className="mt-5"
        variant="stage-primary"
        icon={GoogleIcon}
        label={copy.google}
        busy={busy === "google"}
        disabled={busy === "email"}
        onPress={() => void google()}
        testID="sign-in-google"
      />

      <View className="mt-3 h-5 flex-row items-center gap-3" importantForAccessibility="no-hide-descendants">
        <View className="h-px flex-1 bg-pp-ink-muted" />
        <Text variant="body-sm" className="text-pp-outline-strong">
          {copy.or}
        </Text>
        <View className="h-px flex-1 bg-pp-ink-muted" />
      </View>

      <TextField
        className="mt-3"
        tone="stage"
        label={copy.emailLabel}
        placeholder={copy.emailPlaceholder}
        value={email}
        onChangeText={setEmail}
        problem={emailProblem ? copy.needEmail : null}
        keyboardType="email-address"
        autoCapitalize="none"
        autoCorrect={false}
        autoComplete="email"
        textContentType="emailAddress"
        returnKeyType="send"
        onSubmitEditing={() => void sendLink()}
        testID="sign-in-email"
      />

      {problem && !emailProblem ? (
        <View className="mt-3">
          <Notice text={PROBLEM_WORDS[problem]} testID="sign-in-problem" />
        </View>
      ) : null}

      <Button
        className="mt-3"
        variant="stage-secondary"
        label={copy.sendLink}
        busyLabel={copy.sending}
        busy={busy === "email"}
        disabled={busy === "google"}
        onPress={() => void sendLink()}
        testID="sign-in-send"
      />

      <Text variant="body-sm" className="mt-4 text-center text-pp-outline-strong">
        {copy.agreeLead}{" "}
        <Text variant="body-sm" weight="semibold" className="text-pp-brand-on-dark" onPress={site ? () => void Linking.openURL(`${site}/terms`) : undefined} accessibilityRole="link">
          {copy.terms}
        </Text>{" "}
        {copy.agreeAnd}{" "}
        <Text variant="body-sm" weight="semibold" className="text-pp-brand-on-dark" onPress={site ? () => void Linking.openURL(`${site}/privacy`) : undefined} accessibilityRole="link">
          {copy.privacy}
        </Text>
        .
      </Text>
    </StageScreen>
  );
}

/** The picture at the top (examples, not real figures): two spends and the white Safe-to-Spend card, slightly tilted. */
function Preview() {
  const [a, b] = copy.previewSpends;
  return (
    <View className="relative mt-4 h-[156px]" importantForAccessibility="no-hide-descendants" accessible={false}>
      <View className="absolute left-0 top-[34px] w-[168px] rounded-pp-lg border border-pp-ink-muted bg-pp-hero px-3.5 py-2.5" style={{ transform: [{ rotate: "-3deg" }] }}>
        <Text variant="body-sm" className="text-pp-outline-strong">
          {a.label}
        </Text>
        <Text variant="title-md" weight="bold" tabular className="mt-0.5 text-pp-on-hero">
          {a.amount}
        </Text>
      </View>
      <View className="absolute right-0 top-0 w-[168px] rounded-pp-lg border border-pp-ink-muted bg-pp-hero px-3.5 py-2.5" style={{ transform: [{ rotate: "2deg" }] }}>
        <Text variant="body-sm" className="text-pp-outline-strong">
          {b.label}
        </Text>
        <Text variant="title-md" weight="bold" tabular className="mt-0.5 text-pp-on-hero">
          {b.amount}
        </Text>
      </View>
      <View className="absolute left-12 top-[78px] w-[212px] rounded-pp-lg bg-pp-surface px-4 py-3" style={{ transform: [{ rotate: "-2deg" }] }}>
        <Text variant="overline" className="text-pp-brand">
          {copy.previewSafeLabel}
        </Text>
        <Text variant="amount-md" weight="extrabold" tabular className="mt-1 text-pp-ink">
          {copy.previewSafeAmount}
        </Text>
      </View>
    </View>
  );
}
