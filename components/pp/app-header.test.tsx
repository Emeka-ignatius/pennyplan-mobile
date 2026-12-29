import { fireEvent, render, screen } from "@testing-library/react-native";

import { syncPressFor } from "@/components/shell/sync-press";
import { CircleCheckBig, CloudOff, TriangleAlert, WifiOff } from "@/components/ui/icons";
import { homeCopy, homeCopyEnglish } from "@/lib/messages/copy";

import { AppHeader, syncMark } from "./app-header";

const mockPush = jest.fn();
jest.mock("expo-router", () => ({ router: { push: (...a: unknown[]) => mockPush(...a) } }));

describe("AppHeader sync mark", () => {
  it("each state has its DESIGN.md icon; 'check this' is the amber TriangleAlert, never red", () => {
    expect(syncMark("saved", 0, "EN")).toMatchObject({ icon: CircleCheckBig, tone: "income", label: homeCopyEnglish.allSaved });
    expect(syncMark("waiting", 2, "EN")).toMatchObject({ icon: CloudOff, tone: "warning" });
    expect(syncMark("offline", 0, "EN")).toMatchObject({ icon: WifiOff, tone: "warning" });
    expect(syncMark("check", 0, "EN", 2)).toEqual({ icon: TriangleAlert, tone: "warning", label: homeCopyEnglish.needLook(2) });
    expect(syncMark("check", 0, "PCM", 1).label).toBe(homeCopy("PCM").needLook(1));
  });

  it("'check this' says an entry needs a look and, tapped, opens Settings › On this phone", async () => {
    await render(<AppHeader sync="check" refused={1} initials="AO" onAccountPress={() => undefined} onSyncPress={syncPressFor("check")} />);
    const mark = screen.getByTestId("header-sync");
    expect(mark.props.accessibilityLabel).toBe("1 entry needs a look");
    expect(mark.props.accessibilityRole).toBe("button");
    await fireEvent.press(mark);
    expect(mockPush).toHaveBeenCalledWith("/settings/phone");
  });

  it("the other states stay a quiet status, not a button", () => {
    expect(syncPressFor("saved")).toBeUndefined();
    expect(syncPressFor("waiting")).toBeUndefined();
    expect(syncPressFor("offline")).toBeUndefined();
  });
});
