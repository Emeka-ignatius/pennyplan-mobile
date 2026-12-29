import { act, render, screen } from "@testing-library/react-native";
import { colorScheme } from "nativewind";
import { Text } from "react-native";

import { usePalette } from "./palette";
import { LightScope } from "./scope";

function Probe({ id }: { id: string }) {
  const p = usePalette();
  return <Text testID={id}>{[p.scheme, p.colour("ink"), p.tint("cat-food", p.tileAlpha), p.otherBar].join("|")}</Text>;
}

const read = (id: string) => String(screen.getByTestId(id).props.children).split("|");

afterEach(async () => {
  await act(() => colorScheme.set("light"));
});

describe("usePalette", () => {
  it("gives the light colours in light and redraws with the dark ones when the theme changes", async () => {
    await render(<Probe id="p" />);
    expect(read("p")).toEqual(["light", "#0F172A", "rgba(194,65,12,0.12)", "rgba(15,23,42,0.3)"]);
    await act(() => colorScheme.set("dark"));
    expect(read("p")).toEqual(["dark", "#F1F5F9", "rgba(251,146,60,0.18)", "rgba(241,245,249,0.35)"]);
  });

  it("inside a LightScope it stays light in dark (the first-run stage)", async () => {
    await act(() => colorScheme.set("dark"));
    await render(
      <>
        <Probe id="outside" />
        <LightScope>
          <Probe id="inside" />
        </LightScope>
      </>,
    );
    expect(read("outside")[0]).toBe("dark");
    expect(read("inside")).toEqual(["light", "#0F172A", "rgba(194,65,12,0.12)", "rgba(15,23,42,0.3)"]);
  });

  it("keeps the same functions between renders of one theme (no needless redraws below)", async () => {
    const seen: unknown[] = [];
    function Keep() {
      seen.push(usePalette().colour);
      return null;
    }
    const view = await render(<Keep />);
    await view.rerender(<Keep />);
    expect(seen[0]).toBe(seen[1]);
  });
});
