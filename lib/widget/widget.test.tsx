import { renderHook } from "@testing-library/react-native";
import { Platform } from "react-native";
import { requestWidgetUpdate } from "react-native-android-widget";

import type { SessionState } from "@/lib/auth/session";
import { homeCopy, homeCopyEnglish } from "@/lib/lang/words";
import { widgetCopy, widgetCopyEnglish } from "@/lib/messages-native/widget-copy";

import appJson from "../../app.json";
import { memoryKv } from "./kv";
import { figureMustGo, resetWidgetSessionWatchForTests, watchWidgetSession } from "./session-watch";
import { HIDE_KEY, LANG_KEY, readSnapshot, readWidgetLang, SNAPSHOT_KEY, snapshotFrom, writeSnapshot, writeWidgetLang, type WidgetInput, type WidgetSnapshot } from "./snapshot";
import { makeWidgetTaskHandler } from "./task-handler";
import { refreshWidgets } from "./update";
import { useWidgetSnapshot } from "./use-widget-snapshot";
import { APP_SCHEME, LINKS, LOG_SPEND_WIDGET, SAFE_TO_SPEND_WIDGET, WIDGET_NAMES, widgetFor } from "./views";

// The library's own describer (the jest stand-in passes it through: __mocks__/react-native-android-widget.ts).
const { buildWidgetTree } = jest.requireMock("react-native-android-widget") as { buildWidgetTree: (jsx: unknown) => unknown };

// A described widget, as Android gets it: every text, and every tap with its link.
interface Node {
  type: string;
  props: { text?: string; clickAction?: string; clickActionData?: { uri?: string } };
  children?: Node[];
}
const walk = (n: Node): Node[] => [n, ...(n.children ?? []).flatMap(walk)];
const describeWidget = (name: string, input: WidgetInput) => {
  const nodes = walk(buildWidgetTree(widgetFor(name, input)) as Node);
  return {
    texts: nodes.filter((n) => n.type === "TextWidget").map((n) => n.props.text ?? ""),
    taps: nodes.filter((n) => n.props.clickAction).map((n) => (n.props.clickAction === "OPEN_URI" ? n.props.clickActionData?.uri : n.props.clickAction)),
  };
};

const SAFE = {
  basis: "budget",
  period: "WEEK",
  dailyAllowanceKobo: 320000,
  spentTodayKobo: 0,
  leftTodayKobo: 320000,
  remainingInPeriodKobo: 960000,
  daysLeft: 3,
  periodStart: "2026-12-22T00:00:00.000Z",
  periodEnd: "2026-12-29T00:00:00.000Z",
  message: "You're on track.",
} as const;
const AT = new Date(2026, 11, 27, 9, 40).getTime();
const snap = (over: Partial<WidgetSnapshot> = {}): WidgetSnapshot => ({ ...snapshotFrom(SAFE, AT, 0, "user-ada"), ...over });
const input = (over: Partial<WidgetInput> = {}): WidgetInput => ({ snapshot: snap(), hide: false, lang: "EN", now: AT + 60_000, ...over });

describe("the 4×2 widget (safe to spend today)", () => {
  it("shows the figure, the week line and when it was updated, with Log a spend and the mic", () => {
    const w = describeWidget(SAFE_TO_SPEND_WIDGET, input());
    expect(w.texts).toEqual(["SAFE TO SPEND TODAY", "Updated 9:40 am", "₦3,200", "₦9,600 left for the week · 3 days to go", "Log a spend"]);
    expect(w.taps).toEqual(["OPEN_APP", "pennyplan://add", "pennyplan://add?tab=speak"]);
  });

  it("matches Home: today's spends not yet counted come off, never below zero", () => {
    expect(describeWidget(SAFE_TO_SPEND_WIDGET, input({ snapshot: snapshotFrom(SAFE, AT, 50000, "user-ada") })).texts).toContain("₦2,700");
    expect(describeWidget(SAFE_TO_SPEND_WIDGET, input({ snapshot: snapshotFrom(SAFE, AT, 999_999_999, "user-ada") })).texts).toContain("₦0");
  });

  it("with amounts hidden, shows no amount anywhere", () => {
    const w = describeWidget(SAFE_TO_SPEND_WIDGET, input({ hide: true }));
    expect(w.texts).toContain(widgetCopyEnglish.amountHidden);
    expect(w.texts.join(" ")).not.toMatch(/₦|\d+,\d{3}/);
    expect(w.taps).toEqual(["OPEN_APP", LINKS.logSpend, LINKS.speak]);
  });

  it("with nothing kept (signed out, or Home not shown yet): Open PennyPlan, no figure, no name", () => {
    const w = describeWidget(SAFE_TO_SPEND_WIDGET, input({ snapshot: null }));
    expect(w.texts).toEqual([widgetCopyEnglish.openTitle, widgetCopyEnglish.openBody, widgetCopyEnglish.openAction]);
    expect(w.taps.every((t) => t === "OPEN_APP")).toBe(true);
  });

  it("with a figure from an earlier day: no figure, a line to open the app", () => {
    const w = describeWidget(SAFE_TO_SPEND_WIDGET, input({ now: AT + 24 * 60 * 60 * 1000 }));
    expect(w.texts).toContain(widgetCopyEnglish.staleBody);
    expect(w.texts.join(" ")).not.toContain("₦");
  });

  it("with no budget: Set a weekly limit, which opens the new-limit sheet", () => {
    const w = describeWidget(SAFE_TO_SPEND_WIDGET, input({ snapshot: snap({ basis: "recent_income" }) }));
    expect(w.texts).toContain(homeCopyEnglish.setLimit);
    expect(w.taps).toContain(LINKS.setLimit);
    const none = describeWidget(SAFE_TO_SPEND_WIDGET, input({ snapshot: snap({ basis: "none", leftTodayKobo: null, remainingKobo: null }) }));
    expect(none.texts.join(" ")).not.toContain("₦");
    expect(none.texts).toContain(homeCopyEnglish.setLimit);
  });

  it("shows the daily figure in whole naira, rounded down like Home and Budgets", () => {
    const w = describeWidget(SAFE_TO_SPEND_WIDGET, input({ snapshot: snap({ leftTodayKobo: 285_714 }) }));
    expect(w.texts).toContain("₦2,857");
    expect(w.texts.join(" ")).not.toContain("₦2,857.14");
  });

  it("speaks the last language the app knew", () => {
    const w = describeWidget(SAFE_TO_SPEND_WIDGET, input({ lang: "PCM" }));
    expect(w.texts).toContain(widgetCopy("PCM").logSpend);
  });

  it("in Yoruba: the web's reviewed Yoruba lines, English for the rest (the widget's own words, drafts), never a key or a blank", () => {
    const w = describeWidget(SAFE_TO_SPEND_WIDGET, input({ lang: "YO" }));
    expect(w.texts[0]).toBe(homeCopy("YO").safeOverline.toUpperCase());
    expect(homeCopy("YO").safeOverline).not.toBe(homeCopyEnglish.safeOverline); // reviewed in Yoruba
    expect(w.texts).toContain(widgetCopyEnglish.logSpend); // mobile-only: no Yoruba, so English
    expect(w.texts).toContain(widgetCopyEnglish.updated("9:40 am"));
    expect(w.texts.every((t) => t.trim() !== "" && !/^home\./.test(t) && !/[{}]/.test(t))).toBe(true);
    const noBudget = describeWidget(SAFE_TO_SPEND_WIDGET, input({ lang: "YO", snapshot: snap({ basis: "recent_income" }) }));
    expect(noBudget.texts).toContain(homeCopyEnglish.setLimit); // Yoruba line is a draft: English
    expect(describeWidget(LOG_SPEND_WIDGET, input({ lang: "HA" })).texts).toEqual(["Log a spend"]);
  });

  it("keeps any language the web offers (a Yoruba reader's widget stays Yoruba); anything else is English", () => {
    const kv = memoryKv();
    expect(writeWidgetLang("YO", kv)).toBe(true);
    expect(readWidgetLang(kv)).toBe("YO");
    kv.set(LANG_KEY, "FR");
    expect(readWidgetLang(kv)).toBe("EN");
  });
});

describe("the 2×1 widget (Log a spend)", () => {
  it.each([null, snap()])("is Log a spend, opening quick add, whatever is kept", (snapshot) => {
    const w = describeWidget(LOG_SPEND_WIDGET, input({ snapshot }));
    expect(w.texts).toEqual(["Log a spend"]);
    expect(w.taps).toEqual(["pennyplan://add"]);
  });
});

describe("links and config", () => {
  it("the widget's links use the app's scheme", () => {
    expect(appJson.expo.scheme).toBe(APP_SCHEME);
    for (const uri of Object.values(LINKS)) expect(uri.startsWith(`${appJson.expo.scheme}://`)).toBe(true);
  });

  it("app.json declares exactly these two widgets, and a text-only share target", () => {
    const plugins = appJson.expo.plugins as unknown[];
    const entry = (name: string) => (plugins.find((p) => Array.isArray(p) && p[0] === name) as [string, any])[1];
    const widgets = entry("react-native-android-widget").widgets as { name: string; widgetCategory?: string }[];
    expect(widgets.map((w) => w.name)).toEqual([...WIDGET_NAMES]);
    expect(widgets[0].widgetCategory).toBe("home_screen|not_keyguard"); // the figure never on the lock screen
    expect(entry("expo-sharing").android).toEqual({ enabled: true, singleShareMimeTypes: ["text/plain"] });
  });
});

describe("the task handler (Android asks with the app closed)", () => {
  const info = (widgetName: string) => ({ widgetName, widgetId: 7, width: 320, height: 180, screenInfo: { screenHeightDp: 800, screenWidthDp: 360, density: 2, densityDpi: 320, fontScale: 1 } });

  it.each(["WIDGET_ADDED", "WIDGET_UPDATE", "WIDGET_RESIZED"] as const)("draws %s from the snapshot only", async (widgetAction) => {
    const kv = memoryKv();
    writeSnapshot(snap(), kv);
    const fetchSpy = jest.spyOn(globalThis, "fetch");
    const renderWidget = jest.fn();
    await makeWidgetTaskHandler(kv, () => AT + 1000)({ widgetInfo: info(SAFE_TO_SPEND_WIDGET), widgetAction, renderWidget });
    const nodes = walk(buildWidgetTree(renderWidget.mock.calls[0][0]) as Node);
    expect(nodes.map((n) => n.props.text)).toContain("₦3,200");
    expect(fetchSpy).not.toHaveBeenCalled();
    fetchSpy.mockRestore();
  });

  it("draws both sizes, the neutral state and hidden amounts", async () => {
    const kv = memoryKv();
    const handler = makeWidgetTaskHandler(kv, () => AT + 1000);
    const draw = async (name: string) => {
      const renderWidget = jest.fn();
      await handler({ widgetInfo: info(name), widgetAction: "WIDGET_UPDATE", renderWidget });
      return walk(buildWidgetTree(renderWidget.mock.calls[0][0]) as Node).map((n) => n.props.text).filter(Boolean);
    };
    expect(await draw(SAFE_TO_SPEND_WIDGET)).toContain(widgetCopyEnglish.openAction);
    expect(await draw(LOG_SPEND_WIDGET)).toEqual(["Log a spend"]);
    writeSnapshot(snap(), kv);
    kv.set(HIDE_KEY, "1");
    kv.set(LANG_KEY, "PCM");
    const hidden = await draw(SAFE_TO_SPEND_WIDGET);
    expect(hidden).toContain(widgetCopy("PCM").amountHidden);
    expect(hidden.join(" ")).not.toContain("₦");
  });

  it("does nothing for a removed widget or a tap", async () => {
    const renderWidget = jest.fn();
    const handler = makeWidgetTaskHandler(memoryKv());
    await handler({ widgetInfo: info(SAFE_TO_SPEND_WIDGET), widgetAction: "WIDGET_DELETED", renderWidget });
    await handler({ widgetInfo: info(SAFE_TO_SPEND_WIDGET), widgetAction: "WIDGET_CLICK", clickAction: "OPEN_URI", renderWidget });
    expect(renderWidget).not.toHaveBeenCalled();
  });
});

describe("the snapshot", () => {
  const mocked = requestWidgetUpdate as jest.Mock;
  beforeEach(() => mocked.mockClear());

  it("is written when Home has a fresh figure, and the widgets are redrawn once", async () => {
    const kv = memoryKv();
    const refresh = jest.fn(async () => undefined);
    const view = await renderHook((p: { safe: typeof SAFE | undefined; updatedAt: number }) => useWidgetSnapshot({ ...p, notCountedKobo: 0, lang: "EN" } as never, { kv, refresh, userId: () => "user-ada" }), { initialProps: { safe: undefined, updatedAt: 0 } });
    expect(readSnapshot(kv)).toBeNull(); // no figure yet: nothing kept
    await view.rerender({ safe: SAFE, updatedAt: AT });
    expect(readSnapshot(kv)).toEqual(snap());
    const calls = refresh.mock.calls.length;
    await view.rerender({ safe: SAFE, updatedAt: AT }); // the same figure: no redraw
    expect(refresh.mock.calls.length).toBe(calls);
    await view.rerender({ safe: { ...SAFE, leftTodayKobo: 100000 } as never, updatedAt: AT + 60_000 });
    expect(readSnapshot(kv)?.leftTodayKobo).toBe(100000);
    expect(refresh.mock.calls.length).toBe(calls + 1);
    await view.unmount();
  });

  it("keeps no name and nothing but the card's figures", () => {
    expect(Object.keys(snap()).sort()).toEqual(["basis", "daysLeft", "leftTodayKobo", "period", "remainingKobo", "updatedAt", "userId", "v"]);
  });

  it("refreshWidgets redraws both widgets on Android", async () => {
    const kv = memoryKv();
    writeSnapshot(snap(), kv);
    jest.replaceProperty(Platform, "OS", "android");
    await refreshWidgets(kv);
    expect(mocked.mock.calls.map((c) => c[0].widgetName)).toEqual([...WIDGET_NAMES]);
    jest.restoreAllMocks();
  });
});

describe("signing out takes the figure off the widget", () => {
  afterEach(() => resetWidgetSessionWatchForTests());

  const signedIn = (userId: string | null): SessionState => ({ status: "signed-in", token: "t", userId, email: null });

  it("on sign-out, a session ending, or someone else signing in; not while loading or finishing", () => {
    expect(figureMustGo({ status: "signed-out" }, "user-ada")).toBe(true);
    expect(figureMustGo({ status: "expired", userId: "user-ada", email: null }, "user-ada")).toBe(true);
    expect(figureMustGo(signedIn("user-bola"), "user-ada")).toBe(true);
    expect(figureMustGo(signedIn("user-ada"), "user-ada")).toBe(false);
    expect(figureMustGo(signedIn(null), "user-ada")).toBe(false);
    expect(figureMustGo({ status: "loading" }, "user-ada")).toBe(false);
  });

  it("clears the snapshot and redraws when the session changes, and at start when already signed out", async () => {
    const kv = memoryKv();
    writeSnapshot(snap(), kv);
    let session: SessionState = { status: "loading" };
    const listeners = new Set<() => void>();
    const refresh = jest.fn(async () => undefined);
    watchWidgetSession({ getSession: () => session, subscribe: (l) => (listeners.add(l), () => listeners.delete(l)), kv, refresh });
    expect(kv.data.has(SNAPSHOT_KEY)).toBe(true);
    session = signedIn("user-ada");
    listeners.forEach((l) => l());
    expect(kv.data.has(SNAPSHOT_KEY)).toBe(true);
    session = { status: "signed-out" };
    listeners.forEach((l) => l());
    expect(kv.data.has(SNAPSHOT_KEY)).toBe(false);
    expect(refresh).toHaveBeenCalledTimes(1);

    // the next start, already signed out (the snapshot was somehow left): cleared by the first check
    resetWidgetSessionWatchForTests();
    writeSnapshot(snap(), kv);
    watchWidgetSession({ getSession: () => ({ status: "signed-out" }), subscribe: () => () => undefined, kv, refresh });
    expect(kv.data.has(SNAPSHOT_KEY)).toBe(false);
  });
});

describe("the widgets in dark (P5-Widget-Dark)", () => {
  type Described = { props: { backgroundColor?: string; borderColor?: { top?: string } }; children?: Described[] };
  const all = (n: Described): Described[] => [n, ...(n.children ?? []).flatMap(all)];
  const tree = (name: string, scheme?: "light" | "dark") => all(buildWidgetTree(widgetFor(name, input(), scheme)) as Described);
  const fills = (nodes: Described[]) => nodes.map((n) => n.props.backgroundColor);

  it("the buttons take the dark orange and the card gains a 1 dp outline; light stays as it was", () => {
    for (const name of WIDGET_NAMES) {
      const dark = tree(name, "dark");
      expect(fills(dark)).toContain("#FB923C");
      expect(fills(dark)).not.toContain("#C2410C");
      expect(dark[0].props).toMatchObject({ backgroundColor: "#1A2B3D", borderColor: { top: "#1E2A3D" } });
      const light = tree(name, "light");
      expect(fills(light)).toContain("#C2410C");
      expect(light[0].props.borderColor).toBeUndefined();
    }
  });

  it("draws in the theme the phone reports", () => {
    const { Appearance } = jest.requireActual("react-native") as typeof import("react-native");
    const spy = jest.spyOn(Appearance, "getColorScheme").mockReturnValue("dark");
    expect(fills(tree(LOG_SPEND_WIDGET))).toContain("#FB923C");
    spy.mockReturnValue("light");
    expect(fills(tree(LOG_SPEND_WIDGET))).toContain("#C2410C");
    spy.mockRestore();
  });
});
