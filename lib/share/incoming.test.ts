import { MAX_CHARS } from "@/components/add/add-logic";
import { memoryKv } from "@/lib/widget/kv";

import { hrefForSide, hubStep, INCOMING_ROUTE, KEEP_MS, MAX_SHARE_CHARS, redirectSystemPath, resetIncomingForTests, SHARE_KEY, takeKeptShare, textFromPayloads, type IncomingDeps, type SharePayloadLike } from "./incoming";

const ALERT = "Acct:012****789 Amt:NGN5,000.00 DR Desc:TRF TO CHIOMA EZE Chg:NGN26.88 Date:26-Dec-2026 14:14";

function setup(payloads: SharePayloadLike[] = [{ value: ALERT, mimeType: "text/plain", shareType: "text" }]) {
  let shared = payloads;
  let clock = 1_000_000;
  const kv = memoryKv();
  const deps: IncomingDeps = {
    kv,
    now: () => clock,
    getSharedPayloads: jest.fn(() => shared),
    clearSharedPayloads: jest.fn(() => {
      shared = [];
    }),
  };
  return { deps, kv, tick: (ms: number) => (clock += ms), share: (p: SharePayloadLike[]) => (shared = p) };
}

const SHARE_URL = "pennyplan://expo-sharing";
const paste = (text: string) => ({ kind: "go", href: { pathname: "/add", params: { tab: "paste", text } } });

beforeEach(() => resetIncomingForTests());

describe("a share into PennyPlan", () => {
  it.each([true, false])("goes to the hub and opens quick add on Paste alert with the words (app closed: initial=%s)", (initial) => {
    const { deps } = setup();
    expect(redirectSystemPath({ path: SHARE_URL, initial }, deps)).toBe(INCOMING_ROUTE);
    expect(hubStep("app", deps)).toEqual(paste(ALERT));
  });

  it("clears the shared payload at once, so the share never opens quick add twice", () => {
    const { deps, kv } = setup();
    redirectSystemPath({ path: SHARE_URL, initial: true }, deps);
    expect(deps.clearSharedPayloads).toHaveBeenCalledTimes(1);
    expect(hubStep("app", deps)).toEqual(paste(ALERT));
    // the words are gone from memory and from the phone once handed over
    expect(kv.data.has(SHARE_KEY)).toBe(false);
    expect(takeKeptShare(deps)).toBeNull();
    // the app opened again by the same link (e.g. the activity came back): nothing to reopen
    redirectSystemPath({ path: SHARE_URL, initial: true }, deps);
    expect(hubStep("app", deps)).toEqual({ kind: "go", href: "/", say: "nothingToKeep" });
  });

  it("waits while the app works out who is signed in", () => {
    const { deps } = setup();
    redirectSystemPath({ path: SHARE_URL, initial: true }, deps);
    expect(hubStep("loading", deps)).toEqual({ kind: "wait" });
    expect(hubStep("app", deps)).toEqual(paste(ALERT));
  });

  it.each(["signed-out", "expired", "onboarding", "finishing", "phone-fallback", "update-required"] as const)("keeps the words on the phone when %s, and hands them over once the person is in", (gate) => {
    const { deps, kv } = setup();
    redirectSystemPath({ path: SHARE_URL, initial: true }, deps);
    expect(hubStep(gate, deps)).toEqual({ kind: "go", href: "/", say: "kept" });
    expect(JSON.parse(kv.data.get(SHARE_KEY) ?? "{}").text).toBe(ALERT);
    resetIncomingForTests(); // the app was closed during sign-in: only the phone's copy is left
    expect(takeKeptShare(deps)).toBe(ALERT); // Home takes it
    expect(takeKeptShare(deps)).toBeNull();
    expect(kv.data.has(SHARE_KEY)).toBe(false);
  });

  it("drops words kept longer than a day", () => {
    const { deps, kv, tick } = setup();
    redirectSystemPath({ path: SHARE_URL, initial: true }, deps);
    hubStep("signed-out", deps);
    tick(KEEP_MS + 1);
    expect(takeKeptShare(deps)).toBeNull();
    expect(kv.data.has(SHARE_KEY)).toBe(false);
  });

  it("ignores anything that is not words (a picture, a file, blank)", () => {
    expect(textFromPayloads([{ value: "file:///photo.jpg", mimeType: "image/jpeg", shareType: "image" }])).toBeNull();
    expect(textFromPayloads([{ value: "content://x", mimeType: "application/pdf", shareType: "file" }])).toBeNull();
    expect(textFromPayloads([{ value: "   ", mimeType: "text/plain", shareType: "text" }])).toBeNull();
    expect(textFromPayloads([{ value: "img", mimeType: "image/png", shareType: "image" }, { value: " rice 4500 ", mimeType: "text/plain", shareType: "text" }])).toBe("rice 4500");
    const { deps, kv } = setup([{ value: "file:///photo.jpg", mimeType: "image/jpeg", shareType: "image" }]);
    redirectSystemPath({ path: SHARE_URL, initial: false }, deps);
    expect(kv.data.size).toBe(0);
    expect(hubStep("app", deps)).toEqual({ kind: "go", href: "/", say: "nothingToKeep" });
  });

  it("caps long words like the paste box", () => {
    expect(MAX_SHARE_CHARS).toBe(MAX_CHARS);
    const long = "x".repeat(MAX_SHARE_CHARS + 300);
    expect(textFromPayloads([{ value: long, mimeType: "text/plain" }])).toHaveLength(MAX_SHARE_CHARS);
    const { deps } = setup([{ value: long, mimeType: "text/plain" }]);
    redirectSystemPath({ path: SHARE_URL, initial: true }, deps);
    const step = hubStep("app", deps) as unknown as { href: { params: { text: string } } };
    expect(step.href.params.text).toHaveLength(MAX_SHARE_CHARS);
  });

  it("never logs the shared words", () => {
    const spies = (["log", "info", "warn", "error", "debug"] as const).map((m) => jest.spyOn(console, m).mockImplementation(() => undefined));
    const { deps } = setup();
    redirectSystemPath({ path: SHARE_URL, initial: true }, deps);
    hubStep("signed-out", deps);
    takeKeptShare(deps);
    for (const spy of spies) {
      expect(spy).not.toHaveBeenCalled();
      spy.mockRestore();
    }
  });

  it("survives the share store failing to read", () => {
    const { deps } = setup();
    (deps.getSharedPayloads as jest.Mock).mockImplementation(() => {
      throw new Error("native");
    });
    expect(redirectSystemPath({ path: SHARE_URL, initial: true }, deps)).toBe(INCOMING_ROUTE);
    expect(hubStep("app", deps)).toEqual({ kind: "go", href: "/", say: "nothingToKeep" });
  });
});

describe("widget taps", () => {
  it.each([
    ["pennyplan://add", { pathname: "/add" }],
    ["pennyplan://add?tab=speak", { pathname: "/add", params: { tab: "speak" } }],
    ["pennyplan://budgets?budget=new", { pathname: "/budgets", params: { budget: "new" } }],
    ["pennyplan://add?side=business&kind=sale", { pathname: "/business/add", params: { kind: "sale" } }],
    ["pennyplan://add?side=business&kind=sale&speak=1", { pathname: "/business/add", params: { kind: "sale", speak: "1" } }],
    ["pennyplan://add?side=business&kind=nonsense", { pathname: "/business/add", params: { kind: "sale" } }],
  ])("%s opens its screen in the app", (link, href) => {
    const { deps } = setup([]);
    expect(redirectSystemPath({ path: link, initial: true }, deps)).toBe(INCOMING_ROUTE);
    expect(hubStep("loading", deps)).toEqual({ kind: "wait" });
    expect(hubStep("app", deps)).toEqual({ kind: "go", href });
  });

  it("only opens the app when signed out (the tap is not kept)", () => {
    const { deps } = setup([]);
    redirectSystemPath({ path: "pennyplan://add?tab=speak", initial: true }, deps);
    expect(hubStep("signed-out", deps)).toEqual({ kind: "go", href: "/" });
    expect(hubStep("app", deps)).toEqual({ kind: "go", href: "/" });
  });
});

describe("a widget tap meets the sides the person has (hrefForSide)", () => {
  const sale = { pathname: "/business/add", params: { kind: "sale" } } as const;
  const saleSpeak = { pathname: "/business/add", params: { kind: "sale", speak: "1" } } as const;
  const quick = { pathname: "/add" } as const;
  const quickSpeak = { pathname: "/add", params: { tab: "speak" } } as const;

  it("business-only: the personal quick add becomes the business Add sheet on Sale (Speak: listening); never a personal screen", () => {
    expect(hrefForSide(quick, { side: "business-only", business: "on" })).toEqual(sale);
    expect(hrefForSide(quickSpeak, { side: "business-only", business: "on" })).toEqual(saleSpeak);
    expect(hrefForSide(sale, { side: "business-only", business: "on" })).toEqual(sale);
    // the business turned off: the business screens (the "turned off" screen), not the personal side
    expect(hrefForSide(quick, { side: "business-only", business: "paused" })).toBe("/business");
    expect(hrefForSide(saleSpeak, { side: "business-only", business: "paused" })).toBe("/business");
  });

  it("both sides: each link opens its own side", () => {
    expect(hrefForSide(quick, { side: "both", business: "on" })).toEqual(quick);
    expect(hrefForSide(saleSpeak, { side: "both", business: "on" })).toEqual(saleSpeak);
  });

  it("no business on: the business link opens the personal quick add", () => {
    expect(hrefForSide(sale, { side: "personal", business: "off" })).toEqual(quick);
    expect(hrefForSide(saleSpeak, { side: "personal", business: "paused" })).toEqual(quickSpeak);
    expect(hrefForSide(quickSpeak, { side: "personal", business: "off" })).toEqual(quickSpeak);
  });

  it("waits while the answer is still coming", () => {
    expect(hrefForSide(quick, { side: "waiting", business: "loading" })).toBe("wait");
    expect(hrefForSide(sale, { side: "personal", business: "loading" })).toBe("wait");
    expect(hrefForSide(quick, { side: "personal", business: "loading" })).toEqual(quick); // a personal link for someone not business-only needs no business answer
  });

  it("other screens go as they are", () => {
    expect(hrefForSide({ pathname: "/budgets", params: { budget: "new" } }, { side: "business-only", business: "on" })).toEqual({ pathname: "/budgets", params: { budget: "new" } });
    expect(hrefForSide("/", { side: "waiting", business: "loading" })).toBe("/");
  });
});

describe("every other link passes through untouched", () => {
  it.each(["https://www.pennyplan.com.ng/sign-in/confirm?token=abc", "pennyplan://auth/callback", "pennyplan://sign-in/confirm?token=abc", "/home", "pennyplan:///", "not a url"])("%s", (path) => {
    const { deps } = setup();
    expect(redirectSystemPath({ path, initial: true }, deps)).toBe(path);
    expect(deps.getSharedPayloads).not.toHaveBeenCalled();
  });
});
