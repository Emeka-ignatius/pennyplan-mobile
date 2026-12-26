import { fireEvent, render, screen } from "@testing-library/react-native";

import { Button } from "./button";

describe("Button", () => {
  it("is labelled by what it does and runs on press", async () => {
    const onPress = jest.fn();
    await render(<Button label="Save" onPress={onPress} />);
    await fireEvent.press(screen.getByRole("button", { name: "Save" }));
    expect(onPress).toHaveBeenCalledTimes(1);
  });

  it("while busy shows the caller's busy words and a spinner, and ignores presses", async () => {
    const onPress = jest.fn();
    await render(<Button label="Save" busy busyLabel="Saving…" onPress={onPress} />);
    const button = screen.getByRole("button", { name: "Saving…" });
    expect(screen.getByText("Saving…")).toBeTruthy();
    expect(screen.getByTestId("button-spinner")).toBeTruthy();
    expect(button.props.accessibilityState).toMatchObject({ busy: true, disabled: true });
    await fireEvent.press(button);
    expect(onPress).not.toHaveBeenCalled();
  });

  it("keeps its label while busy when no busy words are given", async () => {
    await render(<Button label="Save" busy onPress={() => undefined} />);
    expect(screen.getByText("Save")).toBeTruthy();
  });

  it("disabled ignores presses and says so to a screen reader", async () => {
    const onPress = jest.fn();
    await render(<Button label="Save" disabled onPress={onPress} />);
    const button = screen.getByRole("button", { name: "Save" });
    expect(button.props.accessibilityState).toMatchObject({ disabled: true });
    await fireEvent.press(button);
    expect(onPress).not.toHaveBeenCalled();
  });

  it("is never shorter than the 48 px touch target", async () => {
    for (const variant of ["primary", "secondary", "tonal", "ghost", "destructive-ghost", "destructive", "stage-primary", "stage-secondary"] as const) {
      await render(<Button variant={variant} label={variant} onPress={() => undefined} />);
      expect(screen.getByRole("button", { name: variant }).props.className).toMatch(/\bmin-h-touch\b/);
    }
  });
});
