import { act, render, screen } from "@testing-library/react-native";
import { colorScheme } from "nativewind";
import { useTheme } from "expo-router";
import { Platform, Text } from "react-native";

import { forgetNavigationBarForTests } from "@/lib/theme/navigation-bar";
import { paletteFor } from "@/theme/palette";

import { AppTheme } from "./app-theme";

// The native side of expo-navigation-bar: a development build made before it was added has none.
const mockOptionalModule = jest.fn<unknown, [string]>();
jest.mock("expo", () => {
  const actual = jest.requireActual("expo");
  return { ...actual, requireOptionalNativeModule: (name: string) => (name === "ExpoNavigationBar" ? mockOptionalModule(name) : actual.requireOptionalNativeModule(name)) };
});

// The package itself throws on import when its native module is missing, so it must only be loaded when it exists.
const mockBarStyles: string[] = [];
const mockPackageLoaded = jest.fn();
jest.mock("expo-navigation-bar", () => {
  mockPackageLoaded();
  return { NavigationBar: ({ style }: { style: string }) => (mockBarStyles.push(style), null) };
});

const mockSetBackground = jest.fn((_colour: string) => Promise.resolve());
jest.mock("expo-system-ui", () => ({ setBackgroundColorAsync: (c: string) => mockSetBackground(c) }));

function Probe() {
  const theme = useTheme();
  return <Text testID="probe">{`${theme.dark ? "dark" : "light"} ${String(theme.colors.background)}`}</Text>;
}

beforeEach(() => {
  jest.replaceProperty(Platform, "OS", "android");
  mockBarStyles.length = 0;
  mockPackageLoaded.mockClear();
  mockSetBackground.mockClear();
  mockOptionalModule.mockReset();
  forgetNavigationBarForTests();
});

afterEach(async () => {
  jest.restoreAllMocks();
  await act(() => colorScheme.set("light"));
});

describe("AppTheme and Android's navigation bar", () => {
  it("a build without the navigation bar's native module still gets the whole theme, with no error", async () => {
    mockOptionalModule.mockReturnValue(null);
    await act(() => colorScheme.set("dark"));
    await render(
      <AppTheme>
        <Probe />
      </AppTheme>,
    );
    expect(screen.getByTestId("probe").props.children).toBe(`dark ${paletteFor("dark").colour("canvas")}`);
    expect(mockSetBackground).toHaveBeenLastCalledWith(paletteFor("dark").colour("canvas"));
    expect(mockOptionalModule).toHaveBeenCalledWith("ExpoNavigationBar");
    expect(mockPackageLoaded).not.toHaveBeenCalled();
    expect(mockBarStyles).toEqual([]);
  });

  it("with the module: dark buttons on light, light buttons on dark, following a change of theme", async () => {
    mockOptionalModule.mockReturnValue({});
    await render(
      <AppTheme>
        <Probe />
      </AppTheme>,
    );
    expect(mockBarStyles.at(-1)).toBe("dark");
    await act(() => colorScheme.set("dark"));
    expect(mockBarStyles.at(-1)).toBe("light");
    expect(screen.getByTestId("probe").props.children).toBe(`dark ${paletteFor("dark").colour("canvas")}`);
  });

  it("never loads the package off Android", async () => {
    jest.replaceProperty(Platform, "OS", "ios");
    mockOptionalModule.mockReturnValue({});
    await render(
      <AppTheme>
        <Probe />
      </AppTheme>,
    );
    expect(mockPackageLoaded).not.toHaveBeenCalled();
    expect(screen.getByTestId("probe").props.children).toBe(`light ${paletteFor("light").colour("canvas")}`);
  });
});
