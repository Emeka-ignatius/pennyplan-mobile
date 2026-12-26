import { act, fireEvent, render, screen } from "@testing-library/react-native";
import { useState, type ReactElement } from "react";
import { SafeAreaProvider } from "react-native-safe-area-context";

import { Button } from "./button";
import { __clearAllDrafts, Sheet, useSheetDraft } from "./sheet";
import { TextField } from "./text-field";

function AddSheet({ open, onClose, onSaved }: { open: boolean; onClose: () => void; onSaved?: () => void }) {
  const [note, setNote, clear] = useSheetDraft("test-add", "");
  return (
    <Sheet open={open} onClose={onClose} title="Add a spend" testID="add-sheet">
      <TextField label="Note" value={note} onChangeText={setNote} />
      <Button
        label="Save"
        onPress={() => {
          clear();
          onSaved?.();
        }}
      />
    </Sheet>
  );
}

function Screen() {
  const [open, setOpen] = useState(true);
  return (
    <>
      <Button label="Open" onPress={() => setOpen(true)} />
      {/* the sheet's parent can even go away and come back: the draft lives outside it */}
      {open ? <AddSheet open={open} onClose={() => setOpen(false)} /> : null}
    </>
  );
}

const METRICS = { frame: { x: 0, y: 0, width: 360, height: 800 }, insets: { top: 0, left: 0, right: 0, bottom: 0 } };
const safe = (ui: ReactElement) => <SafeAreaProvider initialMetrics={METRICS}>{ui}</SafeAreaProvider>;

describe("Sheet (SPEC 13.1 item 9)", () => {
  beforeEach(() => __clearAllDrafts());

  it("closes with the ✕ and keeps what was typed for next time, with no Discard prompt", async () => {
    await render(safe(<Screen />));
    await fireEvent.changeText(screen.getByLabelText("Note"), "for market");
    await fireEvent.press(screen.getByTestId("sheet-close"));
    expect(screen.queryByLabelText("Note")).toBeNull();
    expect(screen.queryByText(/discard/i)).toBeNull();
    await fireEvent.press(screen.getByRole("button", { name: "Open" }));
    expect(screen.getByLabelText("Note").props.value).toBe("for market");
  });

  it("the Android back button closes it (onRequestClose)", async () => {
    const onClose = jest.fn();
    await render(safe(<AddSheet open onClose={onClose} />));
    const modal = screen.getByTestId("add-sheet", { includeHiddenElements: true });
    await act(async () => modal.props.onRequestClose());
    expect(onClose).toHaveBeenCalled();
  });

  it("a tap on the scrim closes it", async () => {
    const onClose = jest.fn();
    await render(safe(<AddSheet open onClose={onClose} />));
    // the scrim fades in (opacity 0 at the first frame), so it is looked up with hidden elements included
    await fireEvent.press(screen.getByTestId("sheet-scrim", { includeHiddenElements: true }));
    expect(onClose).toHaveBeenCalled();
  });

  it("starts fresh after a save", async () => {
    const { rerender } = await render(safe(<AddSheet open onClose={() => undefined} />));
    await fireEvent.changeText(screen.getByLabelText("Note"), "bread");
    await fireEvent.press(screen.getByRole("button", { name: "Save" }));
    await rerender(safe(<></>));
    await rerender(safe(<AddSheet open onClose={() => undefined} />));
    expect(screen.getByLabelText("Note").props.value).toBe("");
  });
});
