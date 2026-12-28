type Letter =
  | "A"
  | "B"
  | "C"
  | "D"
  | "E"
  | "F"
  | "G"
  | "H"
  | "I"
  | "J"
  | "K"
  | "L"
  | "M"
  | "N"
  | "O"
  | "P"
  | "Q"
  | "R"
  | "S"
  | "T"
  | "U"
  | "V"
  | "W"
  | "X"
  | "Y"
  | "Z";
type Digit = "0" | "1" | "2" | "3" | "4" | "5" | "6" | "7" | "8" | "9";
type FunctionKey = `F${1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11 | 12}`;
type NamedKey =
  | "Enter"
  | "Escape"
  | "Tab"
  | "Space"
  | "Backspace"
  | "Delete"
  | "Insert"
  | "Home"
  | "End"
  | "PageUp"
  | "PageDown"
  | "ArrowUp"
  | "ArrowDown"
  | "ArrowLeft"
  | "ArrowRight";

/**
 * The last key of a shortcut. Symbols such as "?" are not there, as how to type them depends on the
 * keyboard: read `event.key` for these.
 */
export type ShortcutKey = Letter | Digit | FunctionKey | NamedKey;

type Modifiers = `${"" | "Control+" | "Meta+" | "ControlOrMeta+"}${"" | "Alt+"}${"" | "Shift+"}`;

/**
 * Keys pressed together, e.g. `"Control+Shift+S"`, with only one way to write each. `Meta` is
 * Command on a Mac. `ControlOrMeta` is Command on a Mac, and Control elsewhere.
 */
export type Shortcut = `${Modifiers}${ShortcutKey}`;
