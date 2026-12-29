import { fireEvent, render, screen } from "@testing-library/react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";

import { BottomNav, NAV_ITEM, NAV_ITEMS, type NavKey } from "./bottom-nav";
import { CATEGORY_VISUALS } from "./category-tile";
import {
  ArrowLeftRight,
  ChartNoAxesCombined,
  FileText,
  LayoutDashboard,
  NotebookText,
  SlidersHorizontal,
  SquareChartGantt,
} from "@/components/ui/icons";

const METRICS = { frame: { x: 0, y: 0, width: 360, height: 800 }, insets: { top: 0, left: 0, right: 0, bottom: 0 } };

describe("BottomNav", () => {
  it("uses the owner's chosen icons (Dec 2026)", () => {
    expect(NAV_ITEM.home.icon).toBe(LayoutDashboard);
    expect(NAV_ITEM.activity.icon).toBe(NotebookText);
    expect(NAV_ITEM.insights.icon).toBe(ChartNoAxesCombined);
    expect(NAV_ITEM.budgets.icon).toBe(SquareChartGantt);
    expect(NAV_ITEM.report.icon).toBe(FileText);
    expect(NAV_ITEM.personal.icon).toBe(ArrowLeftRight);
    expect(NAV_ITEM.settings.icon).toBe(SlidersHorizontal);
  });

  it("never uses one icon for two places, nor an icon a category already means", () => {
    const keys = Object.keys(NAV_ITEM) as NavKey[];
    const icons = keys.map((k) => NAV_ITEM[k].icon);
    expect(new Set(icons).size).toBe(icons.length);
    const categoryIcons = new Set(Object.values(CATEGORY_VISUALS).map((v) => v.icon));
    for (const k of keys) expect(categoryIcons.has(NAV_ITEM[k].icon)).toBe(false);
  });

  it("shows Home · Activity · ＋ · Insights · Budgets with labels, and marks the active tab", async () => {
    const onNavigate = jest.fn();
    await render(
      <SafeAreaProvider initialMetrics={METRICS}>
        <BottomNav active="insights" onNavigate={onNavigate} onAdd={jest.fn()} />
      </SafeAreaProvider>,
    );
    expect(NAV_ITEMS.personal).toEqual(["home", "activity", "insights", "budgets"]);
    for (const k of NAV_ITEMS.personal) expect(screen.getByTestId(`nav-${k}`)).toBeTruthy();
    expect(screen.getByTestId("nav-insights").props.accessibilityState).toEqual({ selected: true });
    expect(screen.getByTestId("nav-budgets").props.accessibilityState).toEqual({ selected: false });
    await fireEvent.press(screen.getByTestId("nav-activity"));
    expect(onNavigate).toHaveBeenCalledWith("activity");
  });

  it("business with both sides: Home · Activity · ＋ · Report · Personal (owner, 29 Dec 2026); Personal is never lit", async () => {
    const onNavigate = jest.fn();
    await render(
      <SafeAreaProvider initialMetrics={METRICS}>
        <BottomNav variant="business" active="personal" onNavigate={onNavigate} onAdd={jest.fn()} />
      </SafeAreaProvider>,
    );
    expect(NAV_ITEMS.business).toEqual(["home", "activity", "report", "personal"]);
    expect(screen.queryByTestId("nav-insights")).toBeNull();
    expect(screen.queryByTestId("nav-budgets")).toBeNull();
    expect(screen.getByTestId("nav-personal").props.accessibilityState).toEqual({ selected: false });
    await fireEvent.press(screen.getByTestId("nav-report"));
    expect(onNavigate).toHaveBeenCalledWith("report");
    await fireEvent.press(screen.getByTestId("nav-personal"));
    expect(onNavigate).toHaveBeenCalledWith("personal");
  });

  it("business only keeps Home · Activity · ＋ · Report · Settings", () => expect(NAV_ITEMS["business-only"]).toEqual(["home", "activity", "report", "settings"]));
});
