/**
 * The footage editor's keyboard shortcuts, listed once for the shortcuts
 * sheet (?). The keys follow pro editors (Premiere, Resolve, CapCut and the
 * open-source OpenCut), so hands that know one know this one.
 */

export interface Shortcut {
  /** Each alternative is a list of keys pressed together. */
  keys: string[][];
  label: string;
}

export interface ShortcutGroup {
  title: string;
  shortcuts: Shortcut[];
}

export const FOOTAGE_SHORTCUTS: readonly ShortcutGroup[] = [
  {
    title: "Playback",
    shortcuts: [
      { keys: [["Space"], ["K"]], label: "Play or pause" },
      { keys: [["←"], ["→"], [","], ["."]], label: "Step one frame" },
      {
        keys: [
          ["Shift", "←"],
          ["Shift", "→"],
        ],
        label: "Jump one second",
      },
      { keys: [["J"], ["L"]], label: "Back or ahead one second" },
      { keys: [["↑"], ["↓"]], label: "Previous or next cut or marker" },
      { keys: [["Home"], ["End"]], label: "Start or end of the video" },
    ],
  },
  {
    title: "Editing",
    shortcuts: [
      { keys: [["S"]], label: "Split at the playhead" },
      { keys: [["T"]], label: "Add text at the playhead" },
      { keys: [["Q"]], label: "Trim the clip's start to the playhead" },
      { keys: [["W"]], label: "Trim the clip's end to the playhead" },
      { keys: [["Del"], ["Backspace"]], label: "Delete what is selected" },
      { keys: [["Ctrl", "D"]], label: "Duplicate the selected clips" },
      { keys: [["Ctrl", "C"]], label: "Copy the selected clips" },
      { keys: [["Ctrl", "X"]], label: "Cut the selected clips" },
      { keys: [["Ctrl", "V"]], label: "Paste at the playhead" },
      { keys: [["Shift", "M"]], label: "Mute or unmute the selected clips" },
      { keys: [["Ctrl", "Z"]], label: "Undo" },
      {
        keys: [
          ["Ctrl", "Shift", "Z"],
          ["Ctrl", "Y"],
        ],
        label: "Redo",
      },
    ],
  },
  {
    title: "Selection and markers",
    shortcuts: [
      { keys: [["Ctrl", "A"]], label: "Select every clip" },
      { keys: [["Esc"]], label: "Clear the selection" },
      { keys: [["Ctrl", "Click"]], label: "Add to the selection" },
      { keys: [["M"]], label: "Add or remove a marker" },
    ],
  },
  {
    title: "Timeline",
    shortcuts: [
      { keys: [["="], ["-"]], label: "Zoom in or out" },
      { keys: [["Ctrl", "Scroll"]], label: "Zoom around the pointer" },
      { keys: [["0"]], label: "Fit the whole video" },
      { keys: [["Alt", "Drag"]], label: "Move without snapping" },
      {
        keys: [
          ["Ctrl", "["],
          ["Ctrl", "]"],
        ],
        label: "Hide the tools or the chat",
      },
      { keys: [["?"]], label: "Show these shortcuts" },
    ],
  },
];

/** Ctrl on Windows and Linux reads as ⌘ on a Mac. */
export function keyName(key: string, mac: boolean): string {
  if (!mac) return key;
  return (
    { Ctrl: "⌘", Alt: "⌥", Shift: "⇧", Del: "⌫", Backspace: "⌫" }[key] ?? key
  );
}
