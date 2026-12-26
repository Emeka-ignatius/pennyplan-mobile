import { fireEvent, render, screen } from "@testing-library/react-native";
import { useEffect } from "react";

import { AmountKeypad, useAmountKeypad } from "./amount-keypad";

let lastKobo: number | null = null;
const report = (kobo: number | null) => {
  lastKobo = kobo;
};
function Harness({ initial }: { initial?: number }) {
  const amount = useAmountKeypad(initial);
  useEffect(() => report(amount.kobo), [amount.kobo]);
  return <AmountKeypad digits={amount.digits} onPress={amount.press} />;
}

describe("AmountKeypad", () => {
  it("types an amount, shows it in naira, and gives integer kobo", async () => {
    await render(<Harness />);
    for (const k of ["4", "5", "0", "0"]) await fireEvent.press(screen.getByTestId(`key-${k}`));
    expect(screen.getByTestId("keypad-amount")).toHaveTextContent("₦4,500");
    expect(lastKobo).toBe(450000);
  });

  it("has a labelled backspace, a 'times a thousand' key and a 'three zeros' key", async () => {
    await render(<Harness />);
    await fireEvent.press(screen.getByTestId("key-1"));
    await fireEvent.press(screen.getByRole("button", { name: "Times a thousand" }));
    expect(lastKobo).toBe(100000);
    await fireEvent.press(screen.getByRole("button", { name: "Three zeros" }));
    expect(screen.getByTestId("keypad-amount")).toHaveTextContent("₦1,000,000");
    await fireEvent.press(screen.getByRole("button", { name: "Delete last digit" }));
    expect(lastKobo).toBe(10000000);
  });

  it("starts from a saved amount", async () => {
    await render(<Harness initial={720000} />);
    expect(screen.getByTestId("keypad-amount")).toHaveTextContent("₦7,200");
  });
});
