// Light and dark through NativeWind's CSS variables (tailwind.config.js): the real Tailwind config compiled and run by
// NativeWind's own runtime, so a class name proves what a phone would draw.
import postcss from "postcss";
import tailwind from "tailwindcss";
import { Text, View } from "react-native";
import { act, colorScheme, registerCSS, render, screen, setupAllComponents } from "react-native-css-interop/test";
import { cssToReactNativeRuntime } from "react-native-css-interop/css-to-rn";

import { Segmented } from "@/components/activity/segmented";

import { LightScope } from "./scope";
import { colors, darkColors } from "./tokens";

// eslint-disable-next-line @typescript-eslint/no-require-imports
const config = require("../tailwind.config.js");

const CLASSES = "bg-pp-surface text-pp-ink border-pp-outline bg-pp-scrim bg-pp-canvas shadow-pp-2 shadow-pp-3 bg-pp-handle border-pp-input-border border-pp-selected-border bg-pp-chart-bar dark:bg-pp-navy dark:border-pp-ink-muted border rounded-pp-sm dark:text-pp-on-navy";

async function css(classes = CLASSES) {
  const result = await postcss([tailwind({ ...config, content: [{ raw: classes, extension: "html" }] })]).process("@tailwind base;@tailwind utilities;", { from: undefined });
  return result.css;
}

/** A drawn style with colour strings in upper case (NativeWind lower-cases the root variables' hex). */
const styleOf = (id: string) =>
  Object.fromEntries(Object.entries(screen.getByTestId(id).props.style as Record<string, unknown>).map(([k, v]) => [k, typeof v === "string" ? v.toUpperCase() : v]));
const NO_SHADOW = [0, 0, "#00000000", 0, 0, "#00000000", 0, 0, "#00000000"];

beforeEach(async () => {
  setupAllComponents();
  registerCSS(await css());
  await act(() => colorScheme.set("light"));
});

describe("pp-* classes follow the theme", () => {
  it("light draws the light tokens, dark the dark ones, without the screen changing", async () => {
    await render(
      <View>
        <View testID="card" className="bg-pp-surface border-pp-outline" />
        <Text testID="words" className="text-pp-ink">
          hi
        </Text>
        <View testID="scrim" className="bg-pp-scrim" />
      </View>,
    );
    expect(styleOf("card")).toMatchObject({ backgroundColor: colors.surface, borderColor: colors.outline });
    expect(styleOf("words")).toMatchObject({ color: colors.ink });
    await act(() => colorScheme.set("dark"));
    expect(styleOf("card")).toMatchObject({ backgroundColor: darkColors.surface, borderColor: darkColors.outline });
    expect(styleOf("words")).toMatchObject({ color: darkColors.ink });
    expect(styleOf("scrim")).toMatchObject({ backgroundColor: darkColors.scrim });
    await act(() => colorScheme.set("light"));
    expect(styleOf("card")).toMatchObject({ backgroundColor: colors.surface });
  });

  it("input borders lift in dark (owner, 29 Dec) and a dark: variant applies only in dark", async () => {
    await render(<View testID="box" className="border-pp-input-border" />);
    expect(styleOf("box")).toMatchObject({ borderColor: "#CBD5E1" });
    await act(() => colorScheme.set("dark"));
    expect(styleOf("box")).toMatchObject({ borderColor: "#64748B" });
  });

  it("web tokens (1d14544): selected-border is see-through in light and #94A3B8 in dark; chart-bar is navy 30% / #F1F5F9 35%", async () => {
    await render(
      <View>
        <View testID="chosen" className="border border-pp-selected-border bg-pp-surface dark:bg-pp-navy" />
        <View testID="bar" className="bg-pp-chart-bar" />
      </View>,
    );
    expect(styleOf("chosen")).toMatchObject({ borderColor: "#00000000", backgroundColor: colors.surface });
    expect(styleOf("bar")).toMatchObject({ backgroundColor: "#0F172A4D" });
    await act(() => colorScheme.set("dark"));
    expect(styleOf("chosen")).toMatchObject({ borderColor: "#94A3B8", backgroundColor: darkColors.navy });
    expect(styleOf("bar")).toMatchObject({ backgroundColor: "#F1F5F959" });
  });

  it("Segmented (owner, 29 Dec): the chosen card, its own View, is navy with the selected border in dark; the Pressable never changes class", async () => {
    await render(<Segmented label="Period" value="week" options={[["week", "Week"], ["month", "Month"]] as const} onChange={() => {}} testID="seg" />);
    expect(styleOf("seg-week-chosen")).toMatchObject({ backgroundColor: colors.surface, borderColor: "#00000000" });
    await act(() => colorScheme.set("dark"));
    expect(styleOf("seg-week-chosen")).toMatchObject({ backgroundColor: darkColors.navy, borderColor: "#94A3B8", borderWidth: 1 });
    expect(screen.queryByTestId("seg-month-chosen")).toBeNull();
  });

  it("DESIGN.md: shadows in light, none in dark", async () => {
    await render(<View testID="nav" className="bg-pp-surface shadow-pp-2" />);
    expect(styleOf("nav").boxShadow).not.toEqual(NO_SHADOW);
    await act(() => colorScheme.set("dark"));
    expect(styleOf("nav").boxShadow).toEqual(NO_SHADOW);
  });

  it("inside a LightScope (the first-run stage) the light tokens stay in dark", async () => {
    await render(
      <LightScope>
        <Text testID="stage-words" className="text-pp-ink">
          hi
        </Text>
      </LightScope>,
    );
    await act(() => colorScheme.set("dark"));
    expect(styleOf("stage-words")).toMatchObject({ color: colors.ink });
  });
});

describe("no colour class sets a CSS variable", () => {
  // NativeWind remounts a component whose classes start setting a variable after its first draw (the crash in
  // components/activity/segmented.tsx). Colour classes must only READ variables, so toggling them stays safe.
  it.each(["bg-pp-surface", "text-pp-ink", "border-pp-outline", "dark:border-pp-ink-muted", "active:bg-pp-sunken", "bg-pp-scrim"])("%s", async (cls) => {
    const compiled = cssToReactNativeRuntime(await css(cls), { inlineRem: 16 } as never) as unknown as { rules: Record<string, { variables?: boolean }> };
    expect(compiled.rules[cls]?.variables).toBeFalsy();
  });
});
