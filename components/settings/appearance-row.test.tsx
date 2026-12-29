import { act, fireEvent, render, screen } from "@testing-library/react-native";
import { colorScheme } from "nativewind";

import { NAV_ITEM } from "@/components/pp/bottom-nav";
import { CATEGORY_VISUALS } from "@/components/pp/category-tile";
import { SunMoon } from "@/components/ui/icons";
import { APPEARANCE_KEY } from "@/lib/theme/appearance";
import { memoryKv } from "@/lib/widget/kv";

import { APPEARANCE_ICON, AppearanceRow } from "./appearance-row";

afterEach(async () => {
  await act(() => colorScheme.set("light"));
});

const checked = (name: string) => screen.getByRole("radio", { name }).props.accessibilityState.checked;

describe("Settings › Appearance (P5-Settings)", () => {
  it("offers System, Light and Dark, with System chosen until something is kept", async () => {
    await render(<AppearanceRow lang="EN" kv={memoryKv()} />);
    expect(screen.getByText("Appearance")).toBeTruthy();
    expect(checked("System")).toBe(true);
    expect(checked("Light")).toBe(false);
    expect(checked("Dark")).toBe(false);
  });

  it("Dark switches the app at once and is kept on the phone; System forgets it", async () => {
    const kv = memoryKv();
    await render(<AppearanceRow lang="EN" kv={kv} />);
    await fireEvent.press(screen.getByRole("radio", { name: "Dark" }));
    expect(checked("Dark")).toBe(true);
    expect(colorScheme.get()).toBe("dark");
    expect(kv.data.get(APPEARANCE_KEY)).toBe("dark");
    await fireEvent.press(screen.getByRole("radio", { name: "System" }));
    expect(checked("System")).toBe(true);
    expect(kv.data.has(APPEARANCE_KEY)).toBe(false);
  });

  it("shows what was kept last time", async () => {
    const kv = memoryKv();
    kv.set(APPEARANCE_KEY, "light");
    await render(<AppearanceRow lang="EN" kv={kv} />);
    expect(checked("Light")).toBe(true);
  });

  it("each choice is a 48 px target (40 px plus hitSlop)", async () => {
    await render(<AppearanceRow lang="EN" kv={memoryKv()} />);
    for (const name of ["System", "Light", "Dark"]) {
      const radio = screen.getByRole("radio", { name });
      expect(radio.props.hitSlop).toEqual({ top: 4, bottom: 4 });
    }
  });

  it("leads with the SunMoon tile like the other Settings rows, an icon nothing else means", async () => {
    expect(APPEARANCE_ICON).toBe(SunMoon);
    await render(<AppearanceRow lang="EN" kv={memoryKv()} />);
    expect(JSON.stringify(screen.toJSON())).toContain("RNSVGSvgView");
    const taken = [...Object.values(NAV_ITEM).map((n) => n.icon), ...Object.values(CATEGORY_VISUALS).map((v) => v.icon)];
    expect(taken).not.toContain(SunMoon);
  });
});
