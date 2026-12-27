import { DateTimePickerAndroid } from "@react-native-community/datetimepicker";
import { fireEvent, render, screen } from "@testing-library/react-native";
import { useState } from "react";

import { chooseDay, chooseTime, closeDialog, dialogCount, lastDialog, resetDialog } from "@/test/date-dialog";

import { DateField, TimeField } from "./date-field";
import { dayKey } from "./date-time";

beforeEach(resetDialog);

function Day({ start = null, min, max, onChange = () => undefined }: { start?: string | null; min?: string; max?: string; onChange?: (d: string) => void }) {
  const [day, setDay] = useState<string | null>(start);
  return (
    <DateField
      label="Due date"
      value={day}
      valueLabel={day}
      placeholder="Pick a date"
      min={min}
      max={max}
      onChange={(d) => {
        setDay(d);
        onChange(d);
      }}
      clear={{ label: "Clear", onPress: () => setDay(null) }}
      testID="day"
    />
  );
}

describe("DateField", () => {
  it("shows the placeholder, then opens Android's date dialog on the noon of today", async () => {
    await render(<Day />);
    const field = screen.getByRole("button", { name: "Due date" });
    expect(field.props.accessibilityValue).toEqual({ text: "Pick a date" });
    await fireEvent.press(field);
    expect(dialogCount()).toBe(1);
    const props = lastDialog()!;
    expect(props.mode).toBe("date");
    expect(dayKey(props.value)).toBe(dayKey(new Date()));
    expect(props.value.getHours()).toBe(12);
  });

  it("a chosen day is saved as YYYY-MM-DD and read out as the value", async () => {
    const onChange = jest.fn();
    await render(<Day onChange={onChange} />);
    await fireEvent.press(screen.getByTestId("day"));
    await chooseDay("2026-12-20");
    expect(onChange).toHaveBeenCalledWith("2026-12-20");
    expect(screen.getByRole("button", { name: "Due date" }).props.accessibilityValue).toEqual({ text: "2026-12-20" });
  });

  it("opens on the day already chosen", async () => {
    await render(<Day start="2026-11-03" />);
    await fireEvent.press(screen.getByTestId("day"));
    expect(dayKey(lastDialog()!.value)).toBe("2026-11-03");
  });

  it("closing the dialog changes nothing", async () => {
    const onChange = jest.fn();
    await render(<Day start="2026-11-03" onChange={onChange} />);
    await fireEvent.press(screen.getByTestId("day"));
    await closeDialog();
    expect(onChange).not.toHaveBeenCalled();
    expect(screen.getByText("2026-11-03")).toBeTruthy();
  });

  it("passes its limits to the dialog (whole first and last days) and keeps a day inside them", async () => {
    const onChange = jest.fn();
    await render(<Day min="2026-12-01" max="2026-12-26" onChange={onChange} />);
    await fireEvent.press(screen.getByTestId("day"));
    const props = lastDialog()!;
    expect(dayKey(props.minimumDate!)).toBe("2026-12-01");
    expect(props.minimumDate!.getHours()).toBe(0);
    expect(dayKey(props.maximumDate!)).toBe("2026-12-26");
    expect(props.maximumDate!.getHours()).toBe(23);
    await chooseDay("2027-01-04");
    expect(onChange).toHaveBeenLastCalledWith("2026-12-26");
  });

  it("opens on the nearest allowed day when nothing is chosen and today is outside", async () => {
    await render(<Day min="2099-01-01" />);
    await fireEvent.press(screen.getByTestId("day"));
    expect(dayKey(lastDialog()!.value)).toBe("2099-01-01");
  });

  it("clear is offered only when a day is chosen, and empties it", async () => {
    await render(<Day />);
    expect(screen.queryByTestId("day-clear")).toBeNull();
    await fireEvent.press(screen.getByTestId("day"));
    await chooseDay("2026-12-20");
    await fireEvent.press(screen.getByTestId("day-clear"));
    expect(screen.getByRole("button", { name: "Due date" }).props.accessibilityValue).toEqual({ text: "Pick a date" });
  });

  it("a second tap while the dialog is up opens nothing more", async () => {
    await render(<Day />);
    await fireEvent.press(screen.getByTestId("day"));
    await fireEvent.press(screen.getByTestId("day"));
    expect(dialogCount()).toBe(1);
    await closeDialog();
    await fireEvent.press(screen.getByTestId("day"));
    expect(dialogCount()).toBe(2);
  });

  it("leaving the screen with the dialog up closes it", async () => {
    const view = await render(<Day />);
    await fireEvent.press(screen.getByTestId("day"));
    await view.unmount();
    expect(DateTimePickerAndroid.dismiss).toHaveBeenCalledWith("date");
  });

  it("is at least 48 px to press, as a row and as a chip", async () => {
    await render(<DateField look="chip" label="Pick a date" value={null} valueLabel={null} placeholder="Pick a date" onChange={() => undefined} testID="chip" />);
    const chip = screen.getByTestId("chip");
    expect(chip.props.className).toMatch(/\bh-chip\b/);
    const slop = chip.props.hitSlop as { top: number; bottom: number };
    expect(36 + slop.top + slop.bottom).toBeGreaterThanOrEqual(48);
    await render(<Day />);
    expect(screen.getByTestId("day").props.className).toMatch(/\bh-touch\b/);
  });

  it("disabled: nothing opens", async () => {
    await render(<DateField label="Due date" value={null} valueLabel={null} onChange={() => undefined} disabled testID="off" />);
    await fireEvent.press(screen.getByTestId("off"));
    expect(dialogCount()).toBe(0);
  });
});

function Clock({ start = null, min, max, onOutOfRange }: { start?: string | null; min?: string; max?: string; onOutOfRange?: (t: string) => void }) {
  const [time, setTime] = useState<string | null>(start);
  return <TimeField label="Remind me at" value={time} valueLabel={time} onChange={setTime} min={min} max={max} onOutOfRange={onOutOfRange} clear={{ label: "Use 8pm", onPress: () => setTime(null) }} testID="clock" />;
}

describe("TimeField", () => {
  it("opens Android's time dialog on the time saved, and saves the exact HH:MM chosen", async () => {
    await render(<Clock start="19:30" />);
    expect(screen.getByRole("button", { name: "Remind me at" }).props.accessibilityValue).toEqual({ text: "19:30" });
    await fireEvent.press(screen.getByTestId("clock"));
    const props = lastDialog()!;
    expect(props.mode).toBe("time");
    expect([props.value.getHours(), props.value.getMinutes()]).toEqual([19, 30]);
    await chooseTime("20:47");
    expect(screen.getByRole("button", { name: "Remind me at" }).props.accessibilityValue).toEqual({ text: "20:47" });
  });

  it("a time outside its limits is not saved; it is handed to onOutOfRange", async () => {
    const outside = jest.fn();
    await render(<Clock start="19:30" min="08:00" max="21:00" onOutOfRange={outside} />);
    await fireEvent.press(screen.getByTestId("clock"));
    await chooseTime("22:15");
    expect(outside).toHaveBeenCalledWith("22:15");
    expect(screen.getByText("19:30")).toBeTruthy();
    await fireEvent.press(screen.getByTestId("clock"));
    await chooseTime("21:00");
    expect(screen.getByText("21:00")).toBeTruthy();
  });

  it("with nothing saved it opens on the earliest allowed time", async () => {
    await render(<Clock min="08:00" />);
    await fireEvent.press(screen.getByTestId("clock"));
    expect(lastDialog()!.value.getHours()).toBe(8);
  });

  it("the clear button ('Use 8pm') empties it", async () => {
    await render(<Clock start="19:30" />);
    await fireEvent.press(screen.getByTestId("clock-clear"));
    expect(screen.queryByText("19:30")).toBeNull();
    expect(screen.queryByTestId("clock-clear")).toBeNull();
  });
});
