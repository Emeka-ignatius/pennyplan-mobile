import { fireEvent, render, screen } from "@testing-library/react-native";
import { useState } from "react";

import { Segmented } from "./segmented";

const OPTIONS = [
  ["WEEK", "This week"],
  ["MONTH", "This month"],
] as const;

function Harness() {
  const [value, setValue] = useState<"WEEK" | "MONTH">("WEEK");
  return <Segmented label="Period" value={value} options={OPTIONS} onChange={setValue} testID="seg" />;
}

describe("Segmented", () => {
  it("moving the choice moves the white card and never changes a part's own style (the This month crash)", async () => {
    await render(<Harness />);
    const week = screen.getByTestId("seg-WEEK");
    const month = screen.getByTestId("seg-MONTH");
    const styleBefore = JSON.stringify([week.props.style, month.props.style]);
    expect(screen.getByTestId("seg-WEEK-chosen")).toBeTruthy();
    expect(screen.queryByTestId("seg-MONTH-chosen")).toBeNull();

    await fireEvent.press(month);

    expect(screen.getByTestId("seg-MONTH-chosen")).toBeTruthy();
    expect(screen.queryByTestId("seg-WEEK-chosen")).toBeNull();
    expect(screen.getByTestId("seg-MONTH").props.accessibilityState).toEqual({ checked: true });
    // Same style on both parts, before and after: NativeWind re-creates a Pressable whose shadow class appears later.
    expect(JSON.stringify([screen.getByTestId("seg-WEEK").props.style, screen.getByTestId("seg-MONTH").props.style])).toBe(styleBefore);
    expect(JSON.stringify(screen.getByTestId("seg-WEEK").props.style)).toBe(JSON.stringify(screen.getByTestId("seg-MONTH").props.style));
  });
});
