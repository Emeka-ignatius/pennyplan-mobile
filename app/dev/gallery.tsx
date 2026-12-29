import { Redirect } from "expo-router";
import { useState, type ReactNode } from "react";
import { ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { AmountKeypad, useAmountKeypad } from "@/components/pp/amount-keypad";
import { AppHeader, Logo, type SyncState } from "@/components/pp/app-header";
import { BottomNav, type NavKey, type NavVariant } from "@/components/pp/bottom-nav";
import { CATEGORY_VISUALS, CategoryTile } from "@/components/pp/category-tile";
import { ChannelBadge } from "@/components/pp/channel-badge";
import { EntryRow } from "@/components/pp/entry-row";
import { StageScreen } from "@/components/pp/stage-screen";
import { Button, type ButtonVariant } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Chip } from "@/components/ui/chip";
import { DateField, TimeField } from "@/components/ui/date-field";
import { todayKey } from "@/components/ui/date-time";
import { Divider } from "@/components/ui/divider";
import { CalendarDays, Languages, ListFilter, SlidersHorizontal, Trash2 } from "@/components/ui/icons";
import { ListRow } from "@/components/ui/list-row";
import { Sheet, useSheetDraft } from "@/components/ui/sheet";
import { Skeleton, SkeletonRows } from "@/components/ui/skeleton";
import { Text, type TextVariant } from "@/components/ui/text";
import { TextField } from "@/components/ui/text-field";
import { useToast } from "@/components/ui/toast";
import { homeCopyEnglish as copy } from "@/lib/messages/copy";
import { formatNaira } from "@/lib/money";

/**
 * DEVELOPMENT ONLY: every base component in every state, for checking on the Android emulator (open /dev/gallery).
 * Production builds redirect home. The words here are sample data for looking at components, not product copy.
 */
const TYPE_SCALE: TextVariant[] = ["display-lg", "amount-hero", "headline-lg", "headline-md", "title-md", "amount-md", "body-lg", "body-md", "body-sm", "label-lg", "label-md", "label-sm", "overline"];
const BUTTONS: ButtonVariant[] = ["primary", "secondary", "tonal", "ghost", "destructive-ghost", "destructive"];

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <View className="gap-3 border-b border-pp-outline px-gutter py-5">
      <Text variant="overline" className="text-pp-ink-muted">
        {title}
      </Text>
      {children}
    </View>
  );
}

export default function Gallery() {
  if (!__DEV__) return <Redirect href="/" />;
  return <GalleryBody />;
}

function GalleryBody() {
  const insets = useSafeAreaInsets();
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const [chip, setChip] = useState("week");
  const [toggle, setToggle] = useState(true);
  const [sync, setSync] = useState<SyncState>("saved");
  const [nav, setNav] = useState<NavKey>("home");
  const [variant, setVariant] = useState<NavVariant>("personal");
  const [sheetOpen, setSheetOpen] = useState(false);
  const [draft, setDraft, clearDraft] = useSheetDraft("gallery-note", "");
  const keypad = useAmountKeypad(450000);
  const [showStage, setShowStage] = useState(false);
  const [day, setDay] = useState<string | null>(null);
  const [time, setTime] = useState<string | null>("19:30");

  if (showStage) {
    return (
      <StageScreen progress={{ step: 1, total: 4, label: "1 of 4" }} footer={<Button variant="stage-primary" label="Continue" onPress={() => setShowStage(false)} />}>
        <Logo onDark />
        <Text variant="headline-lg" weight="extrabold" className="mt-4 text-pp-on-hero">
          What should we call you?
        </Text>
        <TextField tone="stage" label="Your first name" placeholder="Ada" className="mt-4" />
        <TextField tone="stage" label="Your email" problem="Add an email like ada@example.com" className="mt-4" />
        <View className="mt-4">
          <Button variant="stage-secondary" label="Email me a sign-in link" onPress={() => setShowStage(false)} />
        </View>
      </StageScreen>
    );
  }

  return (
    <View className="flex-1 bg-pp-canvas" style={{ paddingTop: insets.top }}>
      <AppHeader sync={sync} pending={2} refused={1} initials="AO" onAccountPress={() => undefined} onSyncPress={() => setSync(sync === "saved" ? "waiting" : sync === "waiting" ? "sending" : sync === "sending" ? "offline" : sync === "offline" ? "check" : "saved")} />
      <ScrollView className="flex-1">
        <Section title="Type scale (Inter)">
          {TYPE_SCALE.map((v) => (
            <Text key={v} variant={v}>
              {v.startsWith("amount") ? formatNaira(1245000000) : v}
            </Text>
          ))}
        </Section>

        <Section title="Buttons">
          {BUTTONS.map((v) => (
            <Button key={v} variant={v} label={v} onPress={() => toast.show({ message: v })} />
          ))}
          <Button label={copy.save} busy={busy} busyLabel={copy.saving} onPress={() => setBusy(true)} />
          <Button variant="ghost" label="Stop busy" onPress={() => setBusy(false)} />
          <Button label={copy.save} disabled onPress={() => undefined} />
          <Button variant="destructive-ghost" icon={Trash2} label={copy.delete} fullWidth={false} onPress={() => toast.show({ message: copy.entryRemoved, action: { label: copy.undo, onPress: () => undefined } })} />
          <Button variant="secondary" label="Show the dark (stage) screen" onPress={() => setShowStage(true)} />
        </Section>

        <Section title="Text field">
          <TextField label="Note (optional)" placeholder="for market" helper="Only you can see your entries." />
          <TextField label="Amount (₦)" value="abc" problem={copy.amountUnreadable} />
        </Section>

        <Section title="Chips (36 px look, 48 px target)">
          <View className="flex-row flex-wrap gap-2">
            <Chip label="Filters" icon={ListFilter} outlined onPress={() => undefined} />
            {["today", "week", "month"].map((k) => (
              <Chip key={k} label={k} selected={chip === k} onPress={() => setChip(k)} />
            ))}
          </View>
        </Section>

        <Section title="Cards, rows, switch, divider, badge">
          <Card>
            <Text variant="title-md">Card</Text>
            <Text variant="body-sm" className="text-pp-ink-muted">
              White, 1 px outline, 16 px radius.
            </Text>
          </Card>
          <Card variant="hero">
            <Text variant="overline" className="text-pp-on-hero">
              {copy.safeOverline}
            </Text>
            <Text variant="amount-hero" className="mt-2 text-pp-on-hero">
              {formatNaira(320000)}
            </Text>
            <Text variant="body-sm" className="mt-2.5 text-pp-brand-on-dark">
              {copy.leftFor(formatNaira(960000), "WEEK", 3)}
            </Text>
          </Card>
          <Card variant="tip">
            <Text variant="body-md" className="text-pp-on-brand-container">
              {copy.streakLine(4)}
            </Text>
          </Card>
          <Card variant="list">
            <ListRow icon={Languages} title="Language" subtitle="English" onPress={() => undefined} />
            <ListRow icon={SlidersHorizontal} title="Reminders and alerts" subtitle="3 of 5 on" divided onPress={() => undefined} />
            <ListRow kind="switch" title="Daily reminder" subtitle="8:00 pm" value={toggle} onValueChange={setToggle} divided />
            <ListRow icon={Trash2} title="Delete account" destructive divided onPress={() => undefined} />
          </Card>
          <Divider />
          <View className="flex-row gap-2">
            <ChannelBadge name="OPay" />
            <ChannelBadge name="Cash" />
            <ChannelBadge name="GTBank" />
          </View>
        </Section>

        <Section title="Date and time fields (Android's own dialog)">
          <Card variant="list">
            <DateField label="Due date" icon={CalendarDays} value={day} valueLabel={day} placeholder="Pick a date" min={todayKey()} onChange={setDay} clear={{ label: "Clear", onPress: () => setDay(null) }} />
            <TimeField label="Remind me at" value={time} valueLabel={time} min="08:00" max="21:00" onChange={setTime} onOutOfRange={() => toast.show({ message: "Pick a time between 8am and 9pm." })} clear={{ label: "Use 8pm", onPress: () => setTime(null) }} divided />
            <DateField label="Disabled" value={null} valueLabel={null} placeholder="Pick a date" onChange={() => undefined} disabled divided />
          </Card>
          <View className="flex-row flex-wrap gap-2">
            <Chip label="In 1 week" onPress={() => undefined} />
            <DateField look="chip" label="Pick a date" value={day} valueLabel={day} placeholder="Pick a date" selected={day !== null} max={todayKey()} onChange={setDay} />
          </View>
        </Section>

        <Section title="Category tiles">
          <View className="flex-row flex-wrap gap-2">
            {Object.keys(CATEGORY_VISUALS).map((key) => (
              <CategoryTile key={key} categoryId={`cat_${key}`} type={key.includes("income") || key === "salary_wages" || key === "business_sales" || key === "gifts_received" ? "INCOME" : "EXPENSE"} />
            ))}
          </View>
        </Section>

        <Section title="Entry rows">
          <Card variant="list">
            <EntryRow id="1" title="Rice" channel="OPay" time="Just now" amountKobo={450000} type="EXPENSE" categoryId="cat_food" justAdded onPress={() => undefined} />
            <EntryRow id="2" title="Bus to work" channel="Cash" time="7:55" amountKobo={30000} type="EXPENSE" categoryId="cat_transport_bus" pending divided onPress={() => undefined} />
            <EntryRow id="3" title="Salary" channel="GTBank" time="7:30" amountKobo={2000000} type="INCOME" categoryId="cat_salary_wages" divided onPress={() => undefined} />
            <EntryRow id="4" title="A very long merchant name that will not fit" detail="for market" channel="Moniepoint" time="Yesterday" amountKobo={1245000000} type="EXPENSE" categoryId="cat_shopping" divided />
          </Card>
          <Card variant="list">
            <SkeletonRows count={2} />
          </Card>
          <Skeleton className="h-6 w-32" />
        </Section>

        <Section title="Amount keypad">
          <AmountKeypad digits={keypad.digits} onPress={keypad.press} />
          <Text variant="body-sm" className="text-pp-ink-muted">
            {`kobo: ${keypad.kobo ?? "none"}`}
          </Text>
        </Section>

        <Section title="Sheet (keeps the draft) and toasts">
          <Button variant="secondary" label="Open the sheet" onPress={() => setSheetOpen(true)} />
          <Button variant="tonal" label="Info toast (4 s)" onPress={() => toast.show({ message: copy.savedOnPhone })} />
          <Button variant="tonal" label="Undo toast (10 s)" onPress={() => toast.show({ message: `Rice ${formatNaira(450000)} saved`, action: { label: copy.undo, onPress: () => toast.show({ message: copy.undone }) } })} />
        </Section>

        <Section title="Bottom nav">
          <View className="flex-row flex-wrap gap-2">
            {(["personal", "business", "business-only"] as NavVariant[]).map((v) => (
              <Chip key={v} label={v} selected={variant === v} onPress={() => setVariant(v)} />
            ))}
          </View>
        </Section>
        <View className="h-24" />
      </ScrollView>
      <BottomNav variant={variant} active={nav} onNavigate={setNav} onAdd={() => setSheetOpen(true)} />

      <Sheet open={sheetOpen} onClose={() => setSheetOpen(false)} title={copy.addTitle}>
        <TextField label={copy.noteLabel} value={draft} onChangeText={setDraft} placeholder="for market" />
        <View className="mt-4 gap-2">
          <Button
            label={copy.save}
            onPress={() => {
              clearDraft();
              setSheetOpen(false);
              toast.show({ message: copy.saved, action: { label: copy.undo, onPress: () => undefined } });
            }}
          />
          <Button variant="destructive-ghost" icon={Trash2} label={copy.delete} onPress={() => setSheetOpen(false)} />
        </View>
      </Sheet>
    </View>
  );
}
