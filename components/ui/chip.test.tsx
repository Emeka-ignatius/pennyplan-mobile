import { fireEvent, render, screen } from "@testing-library/react-native";

import { spacing } from "@/theme/tokens";

import { Chip } from "./chip";
import { CHIP_HIT_TARGET } from "./pending-decisions";

describe("Chip (SPEC 13.1 item 10)", () => {
  it("keeps the 36 px look and reaches a 48 px touch target with hitSlop", async () => {
    await render(<Chip label="This week" onPress={() => undefined} />);
    const chip = screen.getByRole("button", { name: "This week" });
    expect(chip.props.className).toMatch(/\bh-chip\b/);
    expect(spacing.chip).toBe("36px");
    const slop = chip.props.hitSlop as { top: number; bottom: number };
    expect(parseInt(spacing.chip, 10) + slop.top + slop.bottom).toBeGreaterThanOrEqual(48);
    expect(CHIP_HIT_TARGET).toBe(48);
  });

  it("says whether it is selected, and presses", async () => {
    const onPress = jest.fn();
    await render(<Chip label="Food" selected onPress={onPress} />);
    const chip = screen.getByRole("button", { name: "Food" });
    expect(chip.props.accessibilityState).toMatchObject({ selected: true });
    await fireEvent.press(chip);
    expect(onPress).toHaveBeenCalled();
  });
});
