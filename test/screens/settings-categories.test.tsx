// Settings › Categories: built-in ones shown and never changeable; your own added, renamed and removed as the web allows, in a
// sheet that keeps what was typed. Removing cannot be undone, so it asks first.
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react-native";
import { Alert } from "react-native";

import { __clearAllDrafts } from "@/components/ui/sheet";
import { homeCopyEnglish } from "@/lib/messages/copy";
import { settingsCopyEnglish as t } from "@/lib/messages/settings-copy";
import { settingsNativeCopyEnglish as n } from "@/lib/messages-native/settings-copy";

import { fakeApi, json, ME, wrap } from "./settings-harness";

jest.mock("expo-router", () => ({ router: { push: jest.fn(), back: jest.fn(), replace: jest.fn(), canGoBack: () => true } }));

// eslint-disable-next-line import/first
import Categories from "@/app/(app)/settings/categories";

const cat = (id: string, name: string, isDefault: boolean, kind = "EXPENSE", parentId: string | null = null) => ({ id, name, kind, parentId, icon: null, isDefault, sortOrder: 1 });
const START = [
  cat("cat_food", "Food", true),
  cat("cat_transport", "Transport", true),
  cat("cat_transport_keke", "Keke", true, "EXPENSE", "cat_transport"),
  cat("cat_salary_wages", "Salary", true, "INCOME"),
  cat("cat_from_my_business", "From my business", true, "INCOME"),
  cat("c_gen", "Generator fuel", false),
];

let api: ReturnType<typeof fakeApi>;

function server(start = START, extra: Parameters<typeof fakeApi>[0] = {}) {
  let list = [...start];
  let next = 1;
  return fakeApi({
    "GET /v1/me": () => json(200, ME),
    "GET /v1/categories": () => json(200, list),
    "POST /v1/categories": (call) => {
      const body = call.body as { name: string; kind: string; parentId?: string | null };
      const created = cat(`c_new${next++}`, body.name, false, body.kind, body.parentId ?? null);
      list = [...list, created];
      return json(201, created);
    },
    "PATCH /v1/categories/c_gen": (call) => {
      list = list.map((c) => (c.id === "c_gen" ? { ...c, ...(call.body as object) } : c));
      return json(200, list.find((c) => c.id === "c_gen"));
    },
    "DELETE /v1/categories/c_gen": () => {
      list = list.filter((c) => c.id !== "c_gen");
      return json(200, { ok: true });
    },
    ...extra,
  });
}

beforeEach(() => __clearAllDrafts());
afterEach(() => {
  api?.restore();
  jest.restoreAllMocks();
});

describe("Categories", () => {
  it("while reading: quiet placeholder rows, and the intro at once", async () => {
    api = fakeApi({ "GET /v1/categories": () => new Promise(() => undefined) });
    await render(wrap(<Categories />));
    expect(screen.getByTestId("settings-loading")).toBeTruthy();
    expect(screen.getByText(t.categoriesIntro)).toBeTruthy();
  });

  it("offline: calm words and 'Try again'", async () => {
    api = fakeApi({ "GET /v1/me": () => json(200, ME), "GET /v1/categories": () => "offline" });
    await render(wrap(<Categories />));
    expect(await screen.findByText("No connection right now", {}, { timeout: 4000 })).toBeTruthy();
    expect(screen.getByTestId("settings-retry")).toBeTruthy();
  });

  it("lists your own (tappable) and the built-in ones by kind (not tappable); 'From my business' is not shown", async () => {
    api = server();
    await render(wrap(<Categories />));
    expect(await screen.findByTestId("category-c_gen")).toBeTruthy();
    expect(screen.getByText(n.categoriesTapHint)).toBeTruthy();
    const spending = screen.getByTestId("categories-built-in-EXPENSE");
    expect(within(spending).getByText("Food")).toBeTruthy();
    expect(within(spending).getByText("Keke")).toBeTruthy();
    expect(within(screen.getByTestId("categories-built-in-INCOME")).getByText("Salary")).toBeTruthy();
    expect(screen.queryByText("From my business")).toBeNull();
    expect(screen.queryByTestId("category-cat_food")).toBeNull();
  });

  it("none of your own yet says so", async () => {
    api = server(START.filter((c) => c.isDefault));
    await render(wrap(<Categories />));
    expect(await screen.findByTestId("categories-none-own")).toBeTruthy();
    expect(screen.getByText(t.categoriesNoneOwn)).toBeTruthy();
  });

  it("adding: a name is needed, a taken name (same kind) is caught, then it is sent with its kind and where it goes under", async () => {
    api = server();
    await render(wrap(<Categories />));
    await screen.findByTestId("category-c_gen");
    await fireEvent.press(screen.getByTestId("category-add"));
    await fireEvent.press(screen.getByTestId("category-save"));
    expect(within(screen.getByTestId("category-problem")).getByText(t.categoryNameNeeded)).toBeTruthy();
    await fireEvent.changeText(screen.getByTestId("category-name"), " food ");
    await fireEvent.press(screen.getByTestId("category-save"));
    expect(within(screen.getByTestId("category-problem")).getByText(t.categoryNameTaken)).toBeTruthy();
    expect(api.sent("POST", "/v1/categories")).toHaveLength(0);

    await fireEvent.changeText(screen.getByTestId("category-name"), "Danfo to work");
    await fireEvent.press(screen.getByTestId("category-under-cat_transport"));
    expect(screen.queryByTestId("category-under-cat_transport_keke")).toBeNull(); // only top-level ones can hold others
    await fireEvent.press(screen.getByTestId("category-save"));
    await waitFor(() => expect(api.sent("POST", "/v1/categories")[0]?.body).toEqual({ name: "Danfo to work", kind: "EXPENSE", parentId: "cat_transport" }));
    expect(await screen.findByText(t.categoryAdded("Danfo to work"))).toBeTruthy();
    expect(await screen.findByText("Danfo to work")).toBeTruthy();
    expect(api.sent("GET", "/v1/categories").length).toBeGreaterThanOrEqual(2); // read again, so quick add sees it too
  });

  it("switching to money in clears 'goes under' and offers money-in ones only", async () => {
    api = server();
    await render(wrap(<Categories />));
    await screen.findByTestId("category-c_gen");
    await fireEvent.press(screen.getByTestId("category-add"));
    await fireEvent.press(screen.getByTestId("category-under-cat_food"));
    await fireEvent.press(screen.getByTestId("category-kind-INCOME"));
    expect(screen.queryByTestId("category-under-cat_food")).toBeNull();
    expect(screen.getByTestId("category-under-cat_salary_wages")).toBeTruthy();
    await fireEvent.changeText(screen.getByTestId("category-name"), "Tips");
    await fireEvent.press(screen.getByTestId("category-save"));
    await waitFor(() => expect(api.sent("POST", "/v1/categories")[0]?.body).toEqual({ name: "Tips", kind: "INCOME", parentId: null }));
  });

  it("a save that does not go through keeps what was typed, and Save shows it is busy while it goes", async () => {
    let answer: (r: Response | "offline") => void = () => undefined;
    api = server(undefined, { "POST /v1/categories": () => new Promise<Response>((r) => (answer = r as (v: Response | "offline") => void)) }); // fakeApi treats a late "offline" as a lost connection
    await render(wrap(<Categories />));
    await screen.findByTestId("category-c_gen");
    await fireEvent.press(screen.getByTestId("category-add"));
    await fireEvent.changeText(screen.getByTestId("category-name"), "Generator repairs");
    await fireEvent.press(screen.getByTestId("category-save"));
    const button = screen.getByTestId("category-save");
    expect(button.props.accessibilityState).toMatchObject({ busy: true, disabled: true });
    expect(within(button).getByText(homeCopyEnglish.saving)).toBeTruthy();
    answer("offline");
    expect(within(await screen.findByTestId("category-problem")).getByText(/No connection right now/)).toBeTruthy();
    expect(screen.getByTestId("category-name").props.value).toBe("Generator repairs");
  });

  it("closing the sheet keeps the draft for next time", async () => {
    api = server();
    await render(wrap(<Categories />));
    await screen.findByTestId("category-c_gen");
    await fireEvent.press(screen.getByTestId("category-add"));
    await fireEvent.changeText(screen.getByTestId("category-name"), "Gen");
    await fireEvent.press(screen.getByTestId("sheet-close"));
    await fireEvent.press(screen.getByTestId("category-add"));
    expect((await screen.findByTestId("category-name")).props.value).toBe("Gen");
  });

  it("tap one of yours to rename it (only the name changes)", async () => {
    api = server();
    await render(wrap(<Categories />));
    await fireEvent.press(await screen.findByTestId("category-c_gen"));
    expect(screen.getByTestId("category-name").props.value).toBe("Generator fuel");
    expect(screen.queryByTestId("category-kind-EXPENSE")).toBeNull();
    await fireEvent.changeText(screen.getByTestId("category-name"), "Diesel");
    await fireEvent.press(screen.getByTestId("category-save"));
    await waitFor(() => expect(api.sent("PATCH", "/v1/categories/c_gen")[0]?.body).toEqual({ name: "Diesel" }));
    expect(await screen.findByText(t.categoryRenamed)).toBeTruthy();
    expect(await screen.findByText("Diesel")).toBeTruthy();
  });

  it("removing asks first (after closing the sheet); 'Keep it' changes nothing, Remove hides it", async () => {
    const alert = jest.spyOn(Alert, "alert");
    api = server();
    await render(wrap(<Categories />));
    await fireEvent.press(await screen.findByTestId("category-c_gen"));
    await fireEvent.press(screen.getByTestId("category-remove"));
    expect(alert).toHaveBeenCalledWith(t.categoryRemoveTitle("Generator fuel"), t.categoryRemoveBody, expect.any(Array));
    const buttons = alert.mock.calls[0][2] as { text: string; onPress?: () => void }[];
    expect(buttons.map((b) => b.text)).toEqual([t.keepIt, t.remove]);
    expect(api.sent("DELETE", "/v1/categories/c_gen")).toHaveLength(0);
    await act(async () => buttons[1].onPress?.());
    await waitFor(() => expect(api.sent("DELETE", "/v1/categories/c_gen")).toHaveLength(1));
    expect(await screen.findByText(t.categoryRemoved("Generator fuel"))).toBeTruthy();
    await waitFor(() => expect(screen.queryByTestId("category-c_gen")).toBeNull());
  });

  it("a remove that does not go through says so calmly and keeps the category", async () => {
    const alert = jest.spyOn(Alert, "alert");
    api = server(undefined, { "DELETE /v1/categories/c_gen": () => "offline" });
    await render(wrap(<Categories />));
    await fireEvent.press(await screen.findByTestId("category-c_gen"));
    await fireEvent.press(screen.getByTestId("category-remove"));
    await act(async () => (alert.mock.calls[0][2] as { onPress?: () => void }[])[1].onPress?.());
    expect(await screen.findByText(/No connection right now/)).toBeTruthy();
    expect(screen.getByTestId("category-c_gen")).toBeTruthy();
  });
});
