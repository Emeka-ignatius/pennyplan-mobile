import { colorScheme } from "nativewind";
import { Appearance } from "react-native";

import { memoryKv } from "@/lib/widget/kv";

import { APPEARANCE_KEY, readAppearance, setAppearance } from "./appearance";
import { bootAppearance } from "./appearance-store";

afterEach(() => {
  jest.restoreAllMocks();
  colorScheme.set("light");
});

describe("Settings › Appearance, kept on the phone", () => {
  it("is System until something else is kept, and ignores anything it does not know", () => {
    const kv = memoryKv();
    expect(readAppearance(kv)).toBe("system");
    kv.set(APPEARANCE_KEY, "purple");
    expect(readAppearance(kv)).toBe("system");
    kv.set(APPEARANCE_KEY, "dark");
    expect(readAppearance(kv)).toBe("dark");
  });

  it("choosing keeps the choice and applies it at once; System forgets it and follows the phone", () => {
    const kv = memoryKv();
    const set = jest.spyOn(colorScheme, "set");
    expect(setAppearance("dark", kv)).toBe(true);
    expect(kv.data.get(APPEARANCE_KEY)).toBe("dark");
    expect(set).toHaveBeenLastCalledWith("dark");
    expect(colorScheme.get()).toBe("dark");
    setAppearance("light", kv);
    expect(kv.data.get(APPEARANCE_KEY)).toBe("light");
    setAppearance("system", kv);
    expect(kv.data.has(APPEARANCE_KEY)).toBe(false);
    expect(set).toHaveBeenLastCalledWith("system");
  });

  it("a choice that can't be kept still applies for now, and says so", () => {
    const kv = { ...memoryKv(), set: () => false };
    expect(setAppearance("dark", kv)).toBe(false);
    expect(colorScheme.get()).toBe("dark");
  });
});

describe("at start (index.js, before anything draws)", () => {
  it("hands a kept Light or Dark to React Native straight away", () => {
    const spy = jest.spyOn(Appearance, "setColorScheme").mockImplementation(() => undefined);
    const kv = memoryKv();
    kv.set(APPEARANCE_KEY, "dark");
    expect(bootAppearance(kv)).toBe("dark");
    expect(spy).toHaveBeenCalledWith("dark");
  });

  it("System leaves the phone's own theme alone", () => {
    const spy = jest.spyOn(Appearance, "setColorScheme").mockImplementation(() => undefined);
    expect(bootAppearance(memoryKv())).toBe("system");
    expect(spy).not.toHaveBeenCalled();
  });

  it("the start-up half never loads NativeWind (it must run before NativeWind reads the colour scheme)", () => {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const src = require("node:fs").readFileSync(require("node:path").join(__dirname, "appearance-store.ts"), "utf8") as string;
    expect(src).not.toMatch(/from "nativewind"|react-native-css-interop/);
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const entry = require("node:fs").readFileSync(require("node:path").join(__dirname, "../../index.js"), "utf8") as string;
    expect(entry.indexOf('import "./lib/theme/boot"')).toBeGreaterThan(-1);
    expect(entry.indexOf('import "./lib/theme/boot"')).toBeLessThan(entry.indexOf('import "expo-router/entry"'));
  });
});
