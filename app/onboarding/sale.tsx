import { useQueryClient } from "@tanstack/react-query";
import { router } from "expo-router";
import { useState } from "react";
import { View } from "react-native";

import { applyWords, blankBusinessForm, canQueueBusinessEntry, categoryName, checkBusinessForm, fillFromWords } from "@/components/business/business-logic";
import { COST_TILE_ORDER } from "@/components/business/business-visuals";
import { businessScreenCopy } from "@/lib/messages-native/business-screens-copy";
import { ChannelPill, SetupHeading, StageTextButton } from "@/components/onboarding/parts";
import { finishSetup } from "@/components/onboarding/setup-actions";
import { useSetup } from "@/components/onboarding/setup-context";
import { ONBOARDING_ROUTES } from "@/components/onboarding/setup-path";
import { StageScreen } from "@/components/pp/stage-screen";
import { Notice } from "@/components/shell/notice";
import { Button } from "@/components/ui/button";
import { Check, ShieldCheck } from "@/components/ui/icons";
import { Text } from "@/components/ui/text";
import { TextField } from "@/components/ui/text-field";
import { useToast } from "@/components/ui/toast";
import { requestSync } from "@/lib/auth/phone";
import type { BusinessCategory, BusinessKind } from "@/lib/business/business-fields";
import { homeCopy } from "@/lib/lang/words";
import { friendlyError } from "@/lib/lang/messages";
import { businessWords } from "@/lib/messages-native/business-copy";
import { businessOnboardingCopy } from "@/lib/messages-native/business-onboarding-copy";
import { formatNaira, parseNairaInput } from "@/lib/money";
import { removeEntry } from "@/lib/offline-sync/outbox";
import { getDb } from "@/lib/offline-sync/runtime";
import { saveBusinessEntry } from "@/lib/queries/business";
import { useBusinessState } from "@/lib/queries/onboarding";
import { paletteFor } from "@/theme/palette";

/** Drawn the same on light and dark phones (DESIGN.md: the first-run stage), so its colours are always the light ones. */
const STAGE = paletteFor("light");

const MAX_CHARS = 200;
/** A sale's amount on the stage is the light green the artboard uses (the dark theme's income colour reads on navy). */
const INCOME_ON_STAGE = paletteFor("dark").colour("income");

/**
 * "Now log your first sale" (B2-FirstSale), the last screen on the My business and Both paths, as the web's FirstSale. Setup is
 * already finished on the server when it shows. The words are read on the phone, so it works with no signal; "Log it" saves a
 * business entry through the outbox (both business fields, client UUID) and asks for a send. "Log it" and "I'll do it later" both
 * end setup with `finishSetup`, and the gate moves on by itself (never by hand). Nothing is queued unless the server has confirmed the
 * business: without it they go back to the business screen.
 *
 * As B2-FirstSale draws it, the top is "<business> is set up" (no step bar: setup is done), and the way out is "Skip for now".
 *
 * Not built here (reported): the "Say it" microphone (the quick-add agent's recording module).
 */
export default function FirstSale() {
  const { colour } = STAGE;
  const queryClient = useQueryClient();
  const toast = useToast();
  const setup = useSetup();
  const { copy, lang } = setup;
  const b = businessWords(lang);
  const business = useBusinessState();
  const bw = businessOnboardingCopy(lang);
  const businessName = business.data?.business?.name ?? null;

  const [text, setText] = useState("");
  const [tab, setTab] = useState<BusinessKind | null>(null); // the toggle, once they have touched it
  const [chosen, setChosen] = useState<BusinessCategory | null>(null);
  const [saving, setSaving] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  const filled = fillFromWords(blankBusinessForm(tab ?? "SALE"), text);
  // "sold 5 packs 12500": the money is the biggest number, the 5 is a count (applyWords reads it so; fillFromWords would give up)
  const words = applyWords(blankBusinessForm(tab ?? "SALE"), text).form;
  const read = { ...filled, form: { ...filled.form, amountText: filled.form.amountText || words.amountText, note: words.note } };
  // Words that say capital or money taken out win: "invested 200k" must not be saved as a sale.
  const said = read.found.kind && (read.form.kind === "CAPITAL_IN" || read.form.kind === "OWNER_DRAW") ? read.form.kind : null;
  const kind: BusinessKind = said ?? tab ?? read.form.kind;
  const category = kind === "COST" ? (chosen ?? read.form.category) : null;
  const amount = parseNairaInput(read.form.amountText);
  const kindWord = { SALE: b.kindSale, COST: b.tabCost, CAPITAL_IN: b.kindCapital, OWNER_DRAW: b.kindTakenOut }[kind];
  const sc = businessScreenCopy(lang);
  const readLine = [kindWord, category ? categoryName(b, category) : words.note || null, homeCopy(lang).dateToday].filter(Boolean).join(" · ");

  async function log() {
    if (saving) return;
    setProblem(null);
    if (!canQueueBusinessEntry(business.data)) return router.replace(ONBOARDING_ROUTES.business);
    const checked = checkBusinessForm({ ...read.form, kind, category, when: "today" });
    if (!checked.ok) return setProblem(checked.problem === "category" ? copy.costForNeeded : copy.saleNeedsAmount);
    setSaving(true);
    try {
      const entry = await saveBusinessEntry(checked.entry);
      const home = homeCopy(lang);
      const undo = async () => {
        await removeEntry(await getDb(), entry.id);
        void requestSync();
        toast.show({ message: home.entryRemoved });
      };
      toast.show({ message: home.savedOnPhone, action: { label: home.undo, onPress: () => void undo() } });
      await finishSetup(queryClient, setup.finished);
    } catch (error) {
      const message = friendlyError(error, lang); // what they typed stays in the box
      setProblem(`${message.title}. ${message.body}`);
    } finally {
      setSaving(false);
    }
  }

  async function later() {
    setLeaving(true);
    await finishSetup(queryClient, setup.finished);
    setLeaving(false); // still here only if the gate could not move yet: let them try again
  }

  const footer = (
    <View className="gap-1">
      {problem ? <Notice text={problem} testID="setup-problem" /> : null}
      <Button variant="stage-primary" label={copy.logIt} busyLabel={copy.logging} busy={saving} disabled={leaving} onPress={() => void log()} testID="sale-log" />
      <StageTextButton label={bw.saleSkip} onPress={() => void later()} disabled={saving || leaving} testID="sale-later" />
      <View className="flex-row items-center justify-center gap-2">
        <ShieldCheck size={16} strokeWidth={1.75} color={colour("outline-strong")} />
        <Text variant="body-sm" className="text-center text-pp-outline-strong">
          {copy.trust}
        </Text>
      </View>
    </View>
  );

  return (
    <StageScreen top={businessName ? <SetUpBadge label={bw.saleSetUp(businessName)} /> : undefined} footer={footer}>
      <Text variant="headline-lg" weight="extrabold" accessibilityRole="header" className="text-pp-on-hero">
        {copy.saleTitleLead}
        <Text variant="headline-lg" weight="extrabold" className="text-pp-brand-on-dark">
          {copy.saleTitleAccent}
        </Text>
      </Text>
      <Text variant="body-md" className="mt-2.5 text-pp-outline-strong">
        {copy.saleHint}
      </Text>

      <View className="mt-4 flex-row gap-2" accessibilityRole="radiogroup" accessibilityLabel={copy.saleKind}>
        <ChannelPill label={copy.saleTab} selected={kind === "SALE"} onPress={() => setTab("SALE")} testID="sale-tab-sale" />
        <ChannelPill label={copy.costTab} selected={kind === "COST"} onPress={() => setTab("COST")} testID="sale-tab-cost" />
      </View>

      <TextField
        tone="stage"
        className="mt-4"
        label={kind === "COST" ? copy.costLabel : copy.saleLabel}
        value={text}
        onChangeText={(next) => setText(next.replace(/\s*[\r\n]+\s*/g, " ").slice(0, MAX_CHARS))}
        placeholder={kind === "COST" ? copy.costPlaceholder : copy.salePlaceholder}
        autoComplete="off"
        returnKeyType="go"
        onSubmitEditing={() => void log()}
        testID="sale-words"
      />
      {amount.ok ? (
        <View accessibilityLiveRegion="polite" className="mt-3 flex-row items-center justify-between gap-3 rounded-pp-lg border border-pp-ink-muted bg-pp-hero px-4 py-3.5" testID="sale-read-card">
          <View className="min-w-0 flex-1">
            <Text variant="headline-lg" tabular style={{ color: kind === "SALE" ? INCOME_ON_STAGE : colour("on-hero") }} testID="sale-amount">
              {kind === "SALE" ? `+${formatNaira(amount.kobo)}` : formatNaira(amount.kobo)}
            </Text>
            <Text variant="body-sm" className="mt-1 text-pp-outline-strong" numberOfLines={1} testID="sale-read">
              {readLine}
            </Text>
          </View>
          <View className="h-7 justify-center rounded-full px-2.5" style={{ backgroundColor: STAGE.tint("brand-on-dark", 0.15) }}>
            <Text variant="label-sm" weight="bold" className="text-pp-brand-on-dark">
              {sc.weRead}
            </Text>
          </View>
        </View>
      ) : null}

      {kind === "COST" ? (
        <>
          <SetupHeading>{copy.costFor}</SetupHeading>
          <View className="mt-2 flex-row flex-wrap gap-2">
            {COST_TILE_ORDER.map((c) => (
              <ChannelPill key={c} label={categoryName(b, c)} selected={category === c} onPress={() => setChosen(c)} testID={`sale-cat-${c}`} />
            ))}
          </View>
        </>
      ) : null}
    </StageScreen>
  );
}

/** "De-Foodies is set up": the green tick in a Deep Blue pill at the top (B2-FirstSale). */
function SetUpBadge({ label }: { label: string }) {
  return (
    <View className="h-touch flex-row items-center gap-2.5 self-start rounded-full border border-pp-ink-muted bg-pp-hero pl-1.5 pr-[18px]" accessibilityRole="header" testID="sale-set-up">
      <View className="items-center justify-center rounded-full" style={{ width: 34, height: 34, flexShrink: 0, backgroundColor: INCOME_ON_STAGE }}>
        <Check size={18} strokeWidth={2.5} color={STAGE.colour("navy")} />
      </View>
      <Text variant="label-lg" className="text-pp-on-hero">
        {label}
      </Text>
    </View>
  );
}
