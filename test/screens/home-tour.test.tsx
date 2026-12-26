// The Home tour (P1-HomeTour) and the web's rule for when it shows: once per person, remembered on the account AND on
// this phone; never while something blocks it; finishing with no signal still counts on this phone.
import { onlineManager, QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import { useState } from "react";
import { Pressable } from "react-native";

import { HomeTour } from "@/components/onboarding/home-tour";
import type { TourStore } from "@/components/onboarding/use-home-tour";
import { onboardingText } from "@/lib/messages-native/onboarding-copy";
import type { Me } from "@/lib/queries/onboarding";
import { keys } from "@/lib/query/keys";

const mockSaveToursSeen = jest.fn();
jest.mock("@/lib/queries/onboarding", () => ({
  ...jest.requireActual("@/lib/queries/onboarding"),
  saveToursSeen: (...a: unknown[]) => mockSaveToursSeen(...a),
}));

const EN = onboardingText("EN");
const ME = { id: "u1", name: "Ada", language: "EN", toursSeen: [], incomePattern: "DAILY", onboardedAt: "2026-12-26T09:00:00.000Z", useFor: "PERSONAL" } as unknown as Me;

function memoryStore(initial: Record<string, string> = {}): TourStore & { data: Record<string, string> } {
  const data = { ...initial };
  return { data, getItem: (k) => data[k] ?? null, setItem: (k, v) => void (data[k] = v), removeItem: (k) => void delete data[k] };
}
// The Penny Bar, as Home would measure it: 16 px from the sides, 200 px down, 56 px tall.
const pennyBar = { current: { measureInWindow: (cb: (x: number, y: number, w: number, h: number) => void) => cb(16, 200, 328, 56) } };

let client: QueryClient;
function wrap(ui: React.ReactElement, me: Me = ME) {
  client = new QueryClient({ defaultOptions: { queries: { staleTime: Infinity, gcTime: Infinity, retry: false } } });
  client.setQueryData(keys.me, me);
  return <QueryClientProvider client={client}>{ui}</QueryClientProvider>;
}

beforeEach(() => {
  jest.clearAllMocks();
  onlineManager.setOnline(true);
  mockSaveToursSeen.mockImplementation(async (toursSeen: string[]) => ({ ...ME, toursSeen }));
});
afterEach(() => client?.clear());
afterAll(() => onlineManager.setOnline(true));

describe("the Home tour", () => {
  it("shows once for someone who has not seen it, pointing at the Penny Bar; Got it remembers it on the phone and the account", async () => {
    const store = memoryStore();
    await render(wrap(<HomeTour targetRef={pennyBar} store={store} delayMs={0} />));
    expect(await screen.findByText(EN.homeTourTitle)).toBeTruthy();
    expect(screen.getByText(EN.homeTourBody)).toBeTruthy();
    expect(screen.getByLabelText(EN.tourDialogLabel)).toBeTruthy();

    await fireEvent.press(screen.getByTestId("home-tour-done"));
    expect(screen.queryByTestId("home-tour")).toBeNull();
    expect(JSON.parse(store.data["pp-tours-seen:u1"])).toEqual(["home"]);
    expect(mockSaveToursSeen).toHaveBeenCalledWith(["home"]);
    await waitFor(() => expect(client.getQueryData<Me>(keys.me)?.toursSeen).toEqual(["home"]));
  });

  it("Skip tour counts as seen too", async () => {
    const store = memoryStore();
    await render(wrap(<HomeTour targetRef={pennyBar} store={store} delayMs={0} />));
    await fireEvent.press(await screen.findByTestId("home-tour-skip"));
    expect(screen.queryByTestId("home-tour")).toBeNull();
    expect(mockSaveToursSeen).toHaveBeenCalledWith(["home"]);
  });

  it("never shows to someone whose account has seen it (a new phone does not repeat it)", async () => {
    await render(wrap(<HomeTour targetRef={pennyBar} store={memoryStore()} delayMs={0} />, { ...ME, toursSeen: ["home"] }));
    await new Promise((r) => setTimeout(r, 30));
    expect(screen.queryByTestId("home-tour")).toBeNull();
  });

  it("seen on this phone only (finished offline): stays hidden and tells the account", async () => {
    const store = memoryStore({ "pp-tours-seen:u1": JSON.stringify(["home"]) });
    await render(wrap(<HomeTour targetRef={pennyBar} store={store} delayMs={0} />));
    await waitFor(() => expect(mockSaveToursSeen).toHaveBeenCalledWith(["home"]));
    expect(screen.queryByTestId("home-tour")).toBeNull();
  });

  it("seen on this phone only, still with no signal: stays hidden on this phone's word alone", async () => {
    onlineManager.setOnline(false);
    const store = memoryStore({ "pp-tours-seen:u1": JSON.stringify(["home"]) });
    await render(wrap(<HomeTour targetRef={pennyBar} store={store} delayMs={0} />));
    await new Promise((r) => setTimeout(r, 30));
    expect(screen.queryByTestId("home-tour")).toBeNull();
    expect(mockSaveToursSeen).not.toHaveBeenCalled();
  });

  it("a different person on the same phone gets their own tour", async () => {
    const store = memoryStore({ "pp-tours-seen:someone-else": JSON.stringify(["home"]) });
    await render(wrap(<HomeTour targetRef={pennyBar} store={store} delayMs={0} />));
    expect(await screen.findByTestId("home-tour")).toBeTruthy();
  });

  it("waits while a sheet is open, then shows", async () => {
    function Home() {
      const [sheetOpen, setSheetOpen] = useState(true);
      return (
        <>
          <Pressable testID="close-sheet" onPress={() => setSheetOpen(false)} />
          <HomeTour targetRef={pennyBar} blocked={sheetOpen} store={memoryStore()} delayMs={0} />
        </>
      );
    }
    await render(wrap(<Home />));
    await new Promise((r) => setTimeout(r, 30));
    expect(screen.queryByTestId("home-tour")).toBeNull();
    await fireEvent.press(screen.getByTestId("close-sheet"));
    expect(await screen.findByTestId("home-tour")).toBeTruthy();
  });

  it("finished with no signal: remembered on the phone, the account is told later", async () => {
    onlineManager.setOnline(false);
    const store = memoryStore();
    await render(wrap(<HomeTour targetRef={pennyBar} store={store} delayMs={0} />));
    await fireEvent.press(await screen.findByTestId("home-tour-done"));
    expect(JSON.parse(store.data["pp-tours-seen:u1"])).toEqual(["home"]);
    expect(mockSaveToursSeen).not.toHaveBeenCalled();
    expect(screen.queryByTestId("home-tour")).toBeNull();
  });

  it("with nothing to point at, the card still shows at the foot of the screen", async () => {
    await render(wrap(<HomeTour store={memoryStore()} delayMs={0} />));
    expect(await screen.findByTestId("home-tour-card")).toBeTruthy();
  });

  it("speaks Pidgin to someone who chose it", async () => {
    await render(wrap(<HomeTour targetRef={pennyBar} store={memoryStore()} delayMs={0} />, { ...ME, language: "PCM" }));
    expect(await screen.findByText(onboardingText("PCM").homeTourTitle)).toBeTruthy();
    expect(screen.getByText("I don hear")).toBeTruthy();
  });
});
