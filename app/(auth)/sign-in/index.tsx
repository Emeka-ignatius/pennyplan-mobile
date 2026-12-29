import { useQueryClient } from "@tanstack/react-query";
import { router, useLocalSearchParams } from "expo-router";
import { type ReactNode, useEffect, useRef, useState } from "react";
import { Keyboard, type LayoutChangeEvent, Linking, type ScrollViewInstance, View } from "react-native";
import Animated, { Easing, FadeIn, FadeInDown, ReduceMotion } from "react-native-reanimated";
import Svg, { Circle, Defs, RadialGradient, Rect, Stop } from "react-native-svg";

import { Logo } from "@/components/pp/app-header";
import { StageScreen } from "@/components/pp/stage-screen";
import { GoogleMark } from "@/components/shell/google-mark";
import { Notice } from "@/components/shell/notice";
import { Button } from "@/components/ui/button";
import { type LucideIcon, ShieldCheck } from "@/components/ui/icons";
import { Text } from "@/components/ui/text";
import { TextField } from "@/components/ui/text-field";
import { webUrl } from "@/lib/auth/config";
import { looksLikeEmail, sendEmailLink, signInWithGoogle } from "@/lib/auth/sign-in";
import { signInCopy as copy } from "@/lib/messages/sign-in-copy";
import { authCopyEnglish as native } from "@/lib/messages-native/auth-copy";
import { splashCopyEnglish, type SplashChip } from "@/lib/messages-native/splash-copy";
import { usePrefersReducedMotion } from "@/lib/shell/reduced-motion";
import { HERO_BLEED, HERO_GROUP, type HeroCard, heroLayout } from "@/lib/shell/sign-in-hero";
import { type TokenColour } from "@/theme/colors";
import { paletteFor } from "@/theme/palette";

/** Drawn the same on light and dark phones (DESIGN.md: the first-run stage), so its colours are always the light ones. */
const STAGE = paletteFor("light");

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
  const { colour } = STAGE;
  const queryClient = useQueryClient();
  const { notice } = useLocalSearchParams<{ notice?: string }>();
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState<"google" | "email" | null>(null);
  const [problem, setProblem] = useState<Problem | null>(notice === "browser" ? "browser" : notice === "expired" ? "linkExpired" : null);
  const scroll = useRef<ScrollViewInstance>(null);
  const emailFocused = useRef(false);
  // When the keyboard opens for the email box, scroll so the box AND "Email me a sign-in link" sit above it.
  useEffect(() => {
    const sub = Keyboard.addListener("keyboardDidShow", () => {
      if (emailFocused.current) scroll.current?.scrollToEnd({ animated: true });
    });
    return () => sub.remove();
  }, []);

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

  // Order as drawn (P1-SignIn): logo, the picture, headline, lead, Google, "or", email, link button, trust line, terms.
  // On a tall phone the picture's area takes the spare height (cards centred in it) and the form stays together below,
  // in thumb reach; on a small phone everything scrolls, and the keyboard never hides the email box or its button.
  return (
    <StageScreen grow avoidKeyboard scrollRef={scroll}>
      <View className="h-8 justify-center">
        <Logo onDark />
      </View>

      <Preview />

      <Text variant="headline-lg" weight="extrabold" accessibilityRole="header" className="text-pp-on-hero">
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
        onFocus={() => {
          emailFocused.current = true;
        }}
        onBlur={() => {
          emailFocused.current = false;
        }}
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

      <View className="mt-4 flex-row items-center justify-center gap-2">
        <ShieldCheck size={18} strokeWidth={1.75} color={colour("brand-on-dark")} />
        <Text variant="body-sm" className="text-pp-outline-strong" testID="sign-in-trust">
          {copy.trust}
        </Text>
      </View>
      <Text variant="body-sm" className="mt-2 text-center text-pp-outline-strong">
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

/** One card's entrance: it floats up into place, staggered (the splash's motion, kept short: DESIGN.md "Motion"). */
const ENTER_EASE = Easing.bezier(0.2, 0, 0, 1);
const enter = (reduced: boolean, order: number) =>
  reduced
    ? FadeIn.duration(200).reduceMotion(ReduceMotion.Never) // reduced motion: a plain fade, no movement
    : FadeInDown.duration(300)
        .delay(80 * order)
        .easing(ENTER_EASE)
        .withInitialValues({ opacity: 0, transform: [{ translateY: 14 }] })
        .reduceMotion(ReduceMotion.Never);

/** A faint splash chip in an empty band of the picture (decoration, the splash's language). */
function FaintChip({ chip, dot, place }: { chip: SplashChip; dot?: TokenColour; place: object }) {
  const { colour } = STAGE;
  const amount = chip.kind === "amount";
  return (
    <Animated.View entering={FadeIn.duration(300).delay(240).reduceMotion(ReduceMotion.Never)} style={[{ position: "absolute", opacity: 0.4 }, place]}>
      <View className={`h-[34px] flex-row items-center gap-1.5 rounded-full px-3.5 ${amount ? "bg-pp-brand-container" : "bg-pp-surface"}`}>
        {dot ? <View className="h-2 w-2 rounded-full" style={{ backgroundColor: colour(dot) }} /> : null}
        <Text variant="label-md" weight={amount ? "bold" : "semibold"} tabular={amount} className={amount ? "text-pp-on-brand-container" : "text-pp-ink"}>
          {chip.label}
        </Text>
      </View>
    </Animated.View>
  );
}

/** The drawn width of each card (its height comes from its words); the layout maths scales them (lib/shell/sign-in-hero.ts). */
const CARD_WIDTH: Record<HeroCard, number> = { bus: 168, airtime: 168, safe: 212 };

/**
 * The picture at the top (examples, not real figures): two spends and the white Safe-to-Spend card, slightly tilted, on
 * a soft warm glow with one faint ring (the splash's rings). It takes the spare height between the logo and the
 * headline; the group, glow and ring are centred in it and grow with it (lib/shell/sign-in-hero.ts). The cards float in
 * once; nothing loops.
 */
function Preview() {
  const { colour } = STAGE;
  const [a, b] = copy.previewSpends;
  const reduced = usePrefersReducedMotion();
  // Until the area is measured, lay out for the smallest one (as drawn).
  const [size, setSize] = useState<{ width: number; height: number }>({ width: HERO_GROUP.width, height: 188 });
  const onLayout = (e: LayoutChangeEvent) => {
    const { width, height } = e.nativeEvent.layout;
    if (Math.abs(width - size.width) > 0.5 || Math.abs(height - size.height) > 0.5) setSize({ width, height });
  };
  const l = heroLayout(size.width, size.height);
  const svgW = size.width + 2 * HERO_BLEED;

  const place = (k: HeroCard) => {
    const box = l.cards[k];
    const w = CARD_WIDTH[k];
    const h = box.height / l.scale;
    return { position: "absolute" as const, left: box.left + box.width / 2 - w / 2, top: box.top + box.height / 2 - h / 2, width: w };
  };
  const card = (k: HeroCard, rotate: string, order: number, children: ReactNode, light = false) => (
    <Animated.View entering={enter(reduced, order)} style={place(k)}>
      <View
        className={light ? "rounded-pp-lg bg-pp-surface px-4 py-3" : "rounded-pp-lg border border-pp-ink-muted bg-pp-hero px-3.5 py-2.5"}
        style={{ transform: [{ scale: l.scale }, { rotate }] }}
      >
        {children}
      </View>
    </Animated.View>
  );

  return (
    <View className="min-h-[188px] flex-1" onLayout={onLayout} importantForAccessibility="no-hide-descendants" accessible={false} testID="sign-in-picture">
      <View style={{ position: "absolute", left: -HERO_BLEED, top: 0 }} pointerEvents="none">
        <Svg width={svgW} height={size.height}>
          <Defs>
            <RadialGradient id="signInGlow" cx={svgW / 2} cy={l.cy} r={l.glowR} gradientUnits="userSpaceOnUse">
              <Stop offset="0" stopColor={colour("brand")} stopOpacity={0.22} />
              <Stop offset="1" stopColor={colour("brand")} stopOpacity={0} />
            </RadialGradient>
          </Defs>
          <Rect x={0} y={0} width={svgW} height={size.height} fill="url(#signInGlow)" />
          <Circle cx={svgW / 2} cy={l.cy} r={l.ringR} stroke={colour("ink-muted")} strokeOpacity={0.45} strokeWidth={1} fill="none" />
        </Svg>
      </View>
      {l.chips ? (
        <>
          <FaintChip chip={splashCopyEnglish.chips[0]} dot="income" place={{ left: l.chips.top.left, top: l.chips.top.top }} />
          <FaintChip chip={splashCopyEnglish.chips[3]} place={{ right: size.width - (l.chips.bottom.left + l.chips.bottom.width), top: l.chips.bottom.top }} />
        </>
      ) : null}
      {card(
        "bus",
        "-3deg",
        0,
        <>
          <Text variant="body-sm" className="text-pp-outline-strong">
            {a.label}
          </Text>
          <Text variant="title-md" weight="bold" tabular className="mt-0.5 text-pp-on-hero">
            {a.amount}
          </Text>
        </>,
      )}
      {card(
        "airtime",
        "2deg",
        1,
        <>
          <Text variant="body-sm" className="text-pp-outline-strong">
            {b.label}
          </Text>
          <Text variant="title-md" weight="bold" tabular className="mt-0.5 text-pp-on-hero">
            {b.amount}
          </Text>
        </>,
      )}
      {card(
        "safe",
        "-2deg",
        2,
        <>
          <Text variant="overline" className="text-pp-brand">
            {copy.previewSafeLabel}
          </Text>
          <Text variant="headline-lg" weight="extrabold" tabular className="mt-1 text-pp-ink">
            {copy.previewSafeAmount}
          </Text>
        </>,
        true,
      )}
    </View>
  );
}
