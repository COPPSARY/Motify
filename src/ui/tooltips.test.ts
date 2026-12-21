import { describe, expect, it } from "vitest";
import { tooltipParts } from "./tooltips";

describe("tooltipParts", () => {
  it("turns a trailing shortcut into keys", () => {
    expect(tooltipParts("Split at the playhead (S)")).toEqual({
      text: "Split at the playhead",
      keys: [["S"]],
    });
    expect(tooltipParts("Redo (Ctrl+Shift+Z)")).toEqual({
      text: "Redo",
      keys: [["Ctrl", "Shift", "Z"]],
    });
  });

  it("uses the Mac symbols on a Mac", () => {
    expect(tooltipParts("Undo (Ctrl+Z)", true).keys).toEqual([["⌘", "Z"]]);
  });

  it("keeps alternatives apart", () => {
    expect(tooltipParts("Delete (Del or Backspace)").keys).toEqual([
      ["Del"],
      ["Backspace"],
    ]);
  });

  it("leaves words in brackets as words", () => {
    expect(tooltipParts("Captions (optional extra)")).toEqual({
      text: "Captions (optional extra)",
      keys: [],
    });
    expect(tooltipParts("Fit preview")).toEqual({
      text: "Fit preview",
      keys: [],
    });
  });
});
