import type { IDomEvent } from "./dom.ts";
import { describe } from "./validation.ts";

/** The keys that are held down, as the DOM says it. */
export interface IModifierKeys {
  readonly ctrlKey: boolean;
  readonly altKey: boolean;
  readonly shiftKey: boolean;
  readonly metaKey: boolean;
}

/** A shortcut, once read. */
export interface IShortcutKeys extends IModifierKeys {
  /** "S", "7", "F1", "Enter"... */
  readonly key: string;
}

export const NO_MODIFIER: IModifierKeys = Object.freeze({
  ctrlKey: false,
  altKey: false,
  shiftKey: false,
  metaKey: false,
});

const LETTER_OR_DIGIT = /^[A-Z\d]$/;
const SHORTCUT =
  /^(Control\+|Meta\+|ControlOrMeta\+)?(Alt\+)?(Shift\+)?([A-Z\d]|F[1-9]|F1[0-2]|Enter|Escape|Tab|Space|Backspace|Delete|Insert|Home|End|PageUp|PageDown|Arrow(?:Up|Down|Left|Right))$/;

/**
 * Reads a shortcut. `isMac` says what `ControlOrMeta` is.
 * @throws {TypeError} If it is not one.
 */
export function readShortcut(shortcut: unknown, isMac: boolean): IShortcutKeys {
  const found = typeof shortcut === "string" ? SHORTCUT.exec(shortcut) : null;
  if (found === null) {
    throw new TypeError(
      `A shortcut must be a key after its modifiers, in this order: Control (or Meta, or ControlOrMeta), Alt, Shift, e.g. "Control+Shift+S", not ${describe(shortcut)}`,
    );
  }
  const [, main, alt, shift, key] = found;
  const command = main === "ControlOrMeta+" ? (isMac ? "Meta+" : "Control+") : main;
  return Object.freeze({
    key,
    ctrlKey: command === "Control+",
    metaKey: command === "Meta+",
    altKey: alt !== undefined,
    shiftKey: shift !== undefined,
  });
}

/**
 * Reads a key on its own.
 * @throws {TypeError} If it is not one.
 */
export function readKey(key: unknown): IShortcutKeys {
  if (typeof key !== "string" || key.includes("+") || !SHORTCUT.test(key)) {
    throw new TypeError(`A key must be one alone, e.g. "S" or "Enter", not ${describe(key)}`);
  }
  return { ...NO_MODIFIER, key };
}

/** What `event.key` is for the key of a shortcut. */
export const keyValueOf = ({ key, shiftKey }: IShortcutKeys): string => {
  if (key === "Space") return " ";
  return LETTER_OR_DIGIT.test(key) && !shiftKey ? key.toLowerCase() : key;
};

/** Whether the event has a character that no shortcut has: that of another alphabet, or of Option. */
const isOtherCharacter = ({ key }: IDomEvent): boolean =>
  // A dead key, such as Option+E on a Mac, has the name "Dead".
  key === "Dead" || /^[^\0-\x7F]/.test(key as string);

/** Whether the event types a character with Alt Graph: it is not a shortcut. */
const isAltGraph = (event: IDomEvent, isMac: boolean): boolean =>
  !isMac && event.getModifierState?.("AltGraph") === true;

/**
 * Whether the place of the key on the keyboard tells what it is, when its character doesn't: with
 * another alphabet, with Option on a Mac, or for a digit, as some keyboards need Shift for these.
 */
function isInPlaceOf(key: string, event: IDomEvent, isMac: boolean): boolean {
  if (/\d/.test(key)) return event.code === `Digit${key}`;
  return event.code === `Key${key}` && isOtherCharacter(event) && !isAltGraph(event, isMac);
}

function isKey(key: string, event: IDomEvent, isMac: boolean): boolean {
  if (key === "Space") return event.key === " ";
  if (!LETTER_OR_DIGIT.test(key)) return event.key === key;
  return event.key?.toUpperCase() === key || isInPlaceOf(key, event, isMac);
}

const MODIFIER_KEYS = ["ctrlKey", "metaKey", "altKey", "shiftKey"] as const;

/** Whether `event` is for the key of `shortcut`, whatever else is held. */
export const matchesKey = (shortcut: IShortcutKeys, event: IDomEvent, isMac: boolean): boolean =>
  // An input method is composing a character: its Enter is not one for the page.
  !event.isComposing && isKey(shortcut.key, event, isMac);

/** Whether `event` is exactly the keys of `shortcut`. */
export const matchesShortcut = (
  shortcut: IShortcutKeys,
  event: IDomEvent,
  isMac: boolean,
): boolean =>
  MODIFIER_KEYS.every((modifier) => event[modifier] === shortcut[modifier]) &&
  matchesKey(shortcut, event, isMac);
