import { useQuery, useQueryClient } from "@tanstack/react-query";
import { router, useLocalSearchParams } from "expo-router";
import { useEffect, useMemo, useRef, useState } from "react";
import { ScrollView, View } from "react-native";

import { useLang, useOnline, useRecentOnPhone } from "@/components/home/hooks";
import { Button } from "@/components/ui/button";
import { Sheet, useSheetDraft } from "@/components/ui/sheet";
import { useToast } from "@/components/ui/toast";
import { koboToDigits } from "@/lib/keypad";
import { homeCopy } from "@/lib/messages/copy";
import { addCopy } from "@/lib/messages-native/add-copy";
import { getDb } from "@/lib/offline-sync/runtime";
import { lastAccountQuery, useAccountList, useCategories } from "@/lib/queries/add-lists";
import { readText, type CaptureResponse } from "@/lib/queries/capture";

import { useAiConsent } from "./ai-consent";
import { draftFromCapture, draftOnPhone, fitCategory, needsCard, readOnPhone, savedName, suggestedCategories, withLastAccount, withType, type AddDraft, type EntryType } from "./add-logic";
import { ConfirmCard } from "./confirm-card";
import { HowTabs, SheetNote, TypeToggle, type AddWay } from "./parts";
import { PasteTab } from "./paste-tab";
import { ReceiptTab } from "./receipt-tab";
import { announceSaved, saveDraft } from "./save-entry";
import { SpeakTab } from "./speak-tab";
import { TypeTab, type Pick } from "./type-tab";
import { useReceipt } from "./use-receipt";
import { useSpeak } from "./use-speak";

/** How long to wait for the words to be read before saving with what the phone can read itself (3G is slow). */
export const READ_WAIT_MS = 8_000;

interface QuickAdd {
  how: AddWay;
  text: string;
  pasteText: string;
  pick: Pick;
  /** the Confirm Card being checked, and where it came from */
  card: AddDraft | null;
  cardFrom: AddWay | null;
}

const blank = (): QuickAdd => ({ how: "type", text: "", pasteText: "", pick: { type: "EXPENSE", typeTouched: false, categoryId: null, accountId: null, when: "today", whenTouched: false }, card: null, cardFrom: null });

/**
 * Waits for `promise` at most `ms`. `stop()` ends the wait at once (the sheet was closed): the timer is cleared and the wait rejects,
 * so nothing is left running behind a closed sheet.
 */
function withTimeout<T>(promise: Promise<T>, ms: number): { result: Promise<T>; stop: () => void } {
  let stop: () => void = () => undefined;
  const result = new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error("slow")), ms);
    stop = () => {
      clearTimeout(timer);
      reject(new Error("closed"));
    };
    promise.then(
      (v) => {
        clearTimeout(timer);
        resolve(v);
      },
      (e) => {
        clearTimeout(timer);
        reject(e);
      },
    );
  });
  return { result, stop };
}

/**
 * Quick add (the ＋): P2-AddType, P2-Income, P2-AddSpeak, P2-AddReceipt, P2-AddPaste and P2-Confirm in one sheet. Opened by
 * the nav's ＋ and the Penny Bar; `/add?type=income` opens on Received, `/add?tab=speak|receipt|paste` on that way, and
 * `/add?tab=paste&text=…` on Paste alert with the words in (the share target; `from=clipboard` means the person just tapped
 * Paste on the Penny Bar, so the new words replace a pasted draft). A voice note or receipt always lands on the Confirm Card.
 *
 * Every entry is saved through the outbox (`saveDraft` → `createEntry`), committed on the phone; the screen never sends
 * anything itself, so logging works with no signal. Closing keeps the draft (SPEC 13.1 item 9); a failed read or save keeps every word.
 */
export function AddScreen() {
  const lang = useLang();
  const copy = homeCopy(lang);
  const words = addCopy(lang);
  const toast = useToast();
  const queryClient = useQueryClient();
  const params = useLocalSearchParams<{ type?: string; tab?: string; text?: string; from?: string }>();
  const [state, setState, clear] = useSheetDraft<QuickAdd>("quick-add", blank);
  const [reading, setReading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const { list: categories, nameOf } = useCategories();
  const accounts = useAccountList();
  const lastAccountId = useQuery(lastAccountQuery).data ?? null;
  const recentEntries = useRecentOnPhone();
  const online = useOnline();
  const consent = useAiConsent(lang);
  const closing = useRef(false);
  // The sheet has gone (closed, or Back): a read still running is stopped, and nothing touches this screen's state any more.
  const gone = useRef(false);
  const stopRead = useRef<(() => void) | null>(null);
  useEffect(() => {
    gone.current = false;
    return () => {
      gone.current = true;
      stopRead.current?.();
    };
  }, []);

  const patch = (changes: Partial<QuickAdd>) => setState((s) => ({ ...s, ...changes }));
  const kindOf = (id: string) => categories.find((c) => c.id === id)?.kind;

  // A link may say where to start (Received, Paste alert with words). It never throws away a draft's words.
  useEffect(() => {
    setState((s) => {
      let next = s;
      if (params.type === "income" || params.type === "expense") {
        const type: EntryType = params.type === "income" ? "INCOME" : "EXPENSE";
        next = { ...next, pick: { ...next.pick, type, typeTouched: true, categoryId: next.pick.categoryId && kindOf(next.pick.categoryId) === type ? next.pick.categoryId : null } };
      }
      // tab = type | speak | receipt | paste
      if (params.tab === "type" || params.tab === "speak" || params.tab === "receipt" || params.tab === "paste") next = { ...next, how: params.tab, card: null };
      // Words from the share target never replace a pasted draft; words the person just pasted from the Penny Bar do.
      if (params.text && (!next.pasteText || params.from === "clipboard")) next = { ...next, pasteText: String(params.text).slice(0, 500) };
      return next;
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [params.type, params.tab, params.text, params.from]);

  const recent = useMemo(() => suggestedCategories(recentEntries.data ?? [], categories, state.pick.type), [recentEntries.data, categories, state.pick.type]);

  const close = () => {
    if (closing.current) return;
    closing.current = true;
    if (router.canGoBack()) router.back();
    else router.replace("/home");
  };

  const setType = (type: EntryType) => {
    setProblem(null);
    setState((s) => ({
      ...s,
      pick: { ...s.pick, type, typeTouched: true, categoryId: s.pick.categoryId && kindOf(s.pick.categoryId) === type ? s.pick.categoryId : null },
      card: s.card ? withType(s.card, type, kindOf) : null,
    }));
  };

  /** The person's own choices on the sheet: they always win over a reading. The starting "Spent" is not a choice (the 16 Dec bug). */
  const picked = (): Partial<AddDraft> => {
    const p = state.pick;
    return { ...(p.typeTouched ? { type: p.type } : {}), ...(p.categoryId ? { categoryId: p.categoryId } : {}), ...(p.accountId ? { accountId: p.accountId } : {}), ...(p.whenTouched ? { when: p.when } : {}) };
  };

  /** A voice note or a receipt was read: always checked on the Confirm Card (nothing is saved before Save). */
  const onCapture = (capture: CaptureResponse) => {
    if (gone.current) return;
    setProblem(null);
    const from: AddWay = capture.channel === "RECEIPT" ? "receipt" : "speak";
    const heard = from === "speak" ? (capture.transcript ?? "").trim() : "";
    let draft = draftFromCapture(capture, heard, picked(), new Date(), kindOf);
    if (state.pick.whenTouched) draft = { ...draft, when: state.pick.when };
    patch({ card: withLastAccount(draft, lastAccountId, accounts), cardFrom: from });
  };
  const typeInstead = () => {
    setProblem(null);
    patch({ how: "type" });
  };
  const speak = useSpeak({ lang, online, ensureConsent: consent.ensure, onCapture });
  const receipt = useReceipt({ lang, online, ensureConsent: consent.ensure, onCapture });
  const capturing = speak.phase !== "idle" || receipt.phase !== "idle";
  const busy = reading || saving || capturing;

  async function save(card: AddDraft) {
    if (saving) return;
    // Never an expense with an income category (or the other way round), whatever path the card came by.
    const draft = fitCategory(card, kindOf);
    if (draft.amountKobo === null) return setProblem(copy.noAmount);
    setProblem(null);
    setSaving(true);
    try {
      const db = await getDb();
      const entry = await saveDraft(db, { ...draft, amountKobo: draft.amountKobo });
      const name = savedName(draft.note, nameOf(draft.categoryId), draft.type === "INCOME" ? copy.received : copy.spent);
      // The entry is safe on the phone: the draft goes (or it could be saved twice) and the toast says so. The toast lives at the
      // app's root, so it shows even if the sheet closed meanwhile; only an open sheet is closed.
      clear();
      if (!gone.current) close();
      void announceSaved({ db, entry, name, captureId: draft.captureId, toast, queryClient, lang });
    } catch {
      if (gone.current) return; // the words stay in the sheet's draft for next time
      setProblem(words.saveProblem); // everything typed stays
      setSaving(false);
    }
  }

  async function read(from: "type" | "paste") {
    if (busy) return;
    const text = (from === "type" ? state.text : state.pasteText).trim();
    const onPhone = readOnPhone(text);
    if (!text || (from === "type" && onPhone.amountKobo === null)) return setProblem(copy.noAmount);
    setProblem(null);
    setReading(true);
    let capture: CaptureResponse | null = null;
    const wait = withTimeout(readText(text), READ_WAIT_MS);
    stopRead.current = wait.stop;
    try {
      capture = await wait.result;
    } catch {
      capture = null; // no signal, too slow, or the reader is busy: the phone reads what it can, and nothing typed is lost
    } finally {
      stopRead.current = null;
    }
    // Closed while reading: nothing is saved behind the person's back; the words stay in the sheet's draft for next time.
    if (gone.current) return;
    setReading(false);

    if (!capture) {
      const draft = withLastAccount(draftOnPhone(text, picked()), lastAccountId, accounts);
      // A typed amount is clear enough to keep at once (it sends when the signal is back); a pasted message is checked first.
      if (from === "type") return save(draft);
      return patch({ card: draft, cardFrom: from });
    }

    const read = draftFromCapture(capture, text, picked(), new Date(), kindOf);
    const p = state.pick;
    let draft: AddDraft = { ...read, when: p.whenTouched ? p.when : read.when, amountKobo: read.amountKobo ?? (from === "type" ? onPhone.amountKobo : null) };
    draft = withLastAccount(draft, lastAccountId, accounts);
    if (needsCard(capture, from, from === "type" ? onPhone.amountKobo : null)) return patch({ card: draft, cardFrom: from });
    return save(draft);
  }

  /** Edit: back to Type with the card's words and amount in the box, and its choices kept. */
  const edit = () => {
    const card = state.card;
    if (!card) return;
    const digits = koboToDigits(card.amountKobo);
    const base = card.note.trim() || (state.cardFrom === "type" ? readOnPhone(state.text).words : "");
    setProblem(null);
    patch({
      how: "type",
      text: [base, digits].filter(Boolean).join(" "),
      pick: { type: card.type, typeTouched: true, categoryId: card.categoryId, accountId: card.accountGuessed ? null : card.accountId, when: card.when, whenTouched: true },
      card: null,
      cardFrom: null,
    });
  };

  const title = state.card ? copy.checkTitle : state.pick.type === "INCOME" ? words.titleIncome : copy.addTitle;

  return (
    <Sheet open onClose={close} title={title} lang={lang} testID="add-sheet">
      <ScrollView keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false} contentContainerClassName="pb-1" testID="add-scroll">
        {state.card ? (
          <ConfirmCard
            draft={state.card}
            onChange={(changes) => patch({ card: { ...state.card!, ...changes } })}
            onSave={() => void save(state.card!)}
            onEdit={edit}
            onUndo={() => {
              setProblem(null);
              patch({ card: null, cardFrom: null });
            }}
            saving={saving}
            categories={categories}
            accounts={accounts}
            nameOf={nameOf}
            lang={lang}
          />
        ) : (
          <View>
            <TypeToggle value={state.pick.type} onChange={setType} labels={{ spent: copy.spent, received: copy.received }} groupLabel={words.typeGroup} />
            <HowTabs
              value={state.how}
              onChange={(how) => { setProblem(null); patch({ how }); }}
              labels={{ type: copy.tabType, speak: copy.speakLabel, receipt: copy.tabReceipt, paste: words.tabPaste }}
              groupLabel={words.howGroup}
              disabled={capturing}
            />
            {state.how === "speak" ? (
              <SpeakTab phase={speak.phase} seconds={speak.seconds} problem={speak.problem} consent={consent.card} onToggle={speak.toggle} onCancel={() => void speak.cancel()} onTypeInstead={typeInstead} lang={lang} />
            ) : state.how === "receipt" ? (
              <ReceiptTab phase={receipt.phase} problem={receipt.problem} preview={receipt.preview} consent={consent.card} onTake={receipt.take} onChoose={receipt.choose} onTypeInstead={typeInstead} lang={lang} />
            ) : state.how === "type" ? (
              <TypeTab
                text={state.text}
                onText={(text) => patch({ text })}
                pick={state.pick}
                onPick={(changes) => patch({ pick: { ...state.pick, ...changes } })}
                lastAccountId={lastAccountId}
                recent={recent}
                all={categories}
                accounts={accounts}
                nameOf={nameOf}
                disabled={busy}
                lang={lang}
              />
            ) : (
              <PasteTab text={state.pasteText} onText={(pasteText) => patch({ pasteText })} disabled={busy} lang={lang} />
            )}
          </View>
        )}
        {problem ? <SheetNote testID="add-problem">{problem}</SheetNote> : null}
        {!state.card && (state.how === "type" || state.how === "paste") ? (
          state.how === "type" ? (
            <Button label={copy.save} busyLabel={reading ? copy.quickBusy : copy.saving} busy={busy} onPress={() => void read("type")} className="mt-2.5" testID="add-save" />
          ) : (
            <Button label={copy.quickButton} busyLabel={copy.quickBusy} busy={busy} disabled={!state.pasteText.trim()} onPress={() => void read("paste")} className="mt-2.5" testID="add-read" />
          )
        ) : null}
      </ScrollView>
    </Sheet>
  );
}
