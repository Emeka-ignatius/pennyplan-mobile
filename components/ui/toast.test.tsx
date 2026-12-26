import { act, fireEvent, render, screen } from "@testing-library/react-native";
import { useEffect } from "react";
import { SafeAreaProvider } from "react-native-safe-area-context";

import { TOAST_INFO_MS, TOAST_UNDO_MS } from "./pending-decisions";
import { ToastProvider, toastDuration, useToast, type ToastOptions } from "./toast";

function Show({ options }: { options: ToastOptions }) {
  const toast = useToast();
  useEffect(() => toast.show(options), [toast, options]);
  return null;
}

const wrap = (options: ToastOptions) => (
  <SafeAreaProvider initialMetrics={{ frame: { x: 0, y: 0, width: 360, height: 800 }, insets: { top: 0, left: 0, right: 0, bottom: 0 } }}>
    <ToastProvider>
      <Show options={options} />
    </ToastProvider>
  </SafeAreaProvider>
);

describe("Toast (SPEC 13.1 item 5)", () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  it("10 s with Undo, 4 s for information", () => {
    expect(TOAST_UNDO_MS).toBe(10_000);
    expect(TOAST_INFO_MS).toBe(4_000);
    expect(toastDuration({ action: { label: "Undo", onPress: () => undefined } })).toBe(10_000);
    expect(toastDuration({})).toBe(4_000);
  });

  it("an info toast leaves after 4 s", async () => {
    await render(wrap({ message: "Saved on your phone" }));
    expect(screen.getByText("Saved on your phone")).toBeTruthy();
    await act(async () => jest.advanceTimersByTime(TOAST_INFO_MS - 1));
    expect(screen.queryByText("Saved on your phone")).toBeTruthy();
    await act(async () => jest.advanceTimersByTime(1));
    expect(screen.queryByText("Saved on your phone")).toBeNull();
  });

  it("an Undo toast stays 10 s, and Undo runs once and closes it", async () => {
    const undo = jest.fn();
    await render(wrap({ message: "Rice saved", action: { label: "Undo", onPress: undo } }));
    await act(async () => jest.advanceTimersByTime(TOAST_INFO_MS + 1));
    expect(screen.getByText("Rice saved")).toBeTruthy();
    await fireEvent.press(screen.getByRole("button", { name: "Undo" }));
    expect(undo).toHaveBeenCalledTimes(1);
    expect(screen.queryByText("Rice saved")).toBeNull();
  });

  it("an untouched Undo toast leaves after 10 s", async () => {
    await render(wrap({ message: "Rice saved", action: { label: "Undo", onPress: () => undefined } }));
    await act(async () => jest.advanceTimersByTime(TOAST_UNDO_MS));
    expect(screen.queryByText("Rice saved")).toBeNull();
  });
});
