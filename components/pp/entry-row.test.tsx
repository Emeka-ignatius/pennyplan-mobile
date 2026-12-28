import { fireEvent, render, screen } from "@testing-library/react-native";

import { EntryRow } from "./entry-row";

describe("EntryRow", () => {
  it("shows an expense in naira through lib/money, with no minus sign", async () => {
    await render(<EntryRow id="e1" title="Rice" channel="OPay" time="9:40" amountKobo={450000} type="EXPENSE" categoryId="cat_food" />);
    expect(screen.getByTestId("entry-amount")).toHaveTextContent("₦4,500");
    expect(screen.getByText("OPay")).toBeTruthy();
  });

  it("shows income with a plus, and kobo only when there is some", async () => {
    await render(<EntryRow id="e2" title="Salary" time="7:30" amountKobo={2000050} type="INCOME" categoryId="cat_salary_wages" />);
    expect(screen.getByTestId("entry-amount")).toHaveTextContent("+₦20,000.50");
  });

  it("formats a long amount in full", async () => {
    await render(<EntryRow id="e3" title="Shop" time="Yesterday" amountKobo={1245000000} type="EXPENSE" />);
    expect(screen.getByTestId("entry-amount")).toHaveTextContent("₦12,450,000");
  });

  it("marks an entry still on the phone, and reads it out naturally", async () => {
    const onPress = jest.fn();
    await render(<EntryRow id="e4" title="Bus" channel="Cash" time="7:55" amountKobo={30000} type="EXPENSE" pending onPress={onPress} />);
    expect(screen.getByTestId("entry-pending")).toBeTruthy();
    const row = screen.getByRole("button", { name: "Spent ₦300, Bus, Cash, 7:55, Waiting to sync" });
    await fireEvent.press(row);
    expect(onPress).toHaveBeenCalledWith("e4");
  });

  it("an entry the server could not take has its own amber mark, not the calm waiting one, and says it needs a look", async () => {
    await render(<EntryRow id="e5" title="Gifts received" time="16 Dec" amountKobo={3_000_000} type="EXPENSE" pending refused onPress={jest.fn()} />);
    expect(screen.getByTestId("entry-refused")).toBeTruthy();
    expect(screen.queryByTestId("entry-pending")).toBeNull();
    expect(screen.getByRole("button", { name: "Spent ₦30,000, Gifts received, 16 Dec, Needs a look before it can send" })).toBeTruthy();
  });
});
