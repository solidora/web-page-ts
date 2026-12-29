import type { IDomElement } from "./dom.ts";
import type { MemoryDocument } from "./memory-document.ts";
import { CONTROL_KINDS, type MemoryElement } from "./memory-element.ts";
import { type IShortcutKeys, keyValueOf, readShortcut } from "./shortcut.ts";
import type { IModifierKeys } from "./types.ts";
import type {
  ElementUser,
  IElementUser,
  IPageUser,
  IPointerButtonOptions,
  IPointerOptions,
  ISelectUser,
  ITextFieldUser,
  IUserActionResult,
} from "./user-types.ts";
import { assertString, describe } from "./validation.ts";

/** The key of each modifier, in the order in which the user presses them. */
const MODIFIERS = [
  ["ctrlKey", "Control"],
  ["metaKey", "Meta"],
  ["altKey", "Alt"],
  ["shiftKey", "Shift"],
] as const;

const NO_MODIFIER: IModifierKeys = Object.freeze({
  ctrlKey: false,
  altKey: false,
  shiftKey: false,
  metaKey: false,
});

const resultOf = (defaultPrevented: boolean): IUserActionResult =>
  Object.freeze({ defaultPrevented });

const isTextField = ({ kind }: MemoryElement): boolean => kind === "input" || kind === "textarea";

const buttonOf = (options?: IPointerButtonOptions): number => options?.button ?? 0;

/** Whether typing `character` writes it in `element`. */
const canWrite = (element: MemoryElement, character: string): boolean =>
  isTextField(element) &&
  !element.hasAttribute("readonly") &&
  (character !== "\n" || element.kind === "textarea");

const isDisabledForClicks = (element: MemoryElement): boolean =>
  element.ancestry.some((one) => isControl(one) && one.isDisabled);

/** What a button that went down on `from`, then up on `to`, clicks: what contains both. */
function findClicked(from: MemoryElement, to: MemoryElement): MemoryElement | undefined {
  const clicked = to.ancestry.find((element) => from.ancestry.includes(element));
  return clicked === undefined || isDisabledForClicks(clicked) ? undefined : clicked;
}

/** What is under the pointer that was on `element`: what replaced it since, if anything did. */
function followPointer(element: MemoryElement): MemoryElement | undefined {
  if (element.isOnPage) return element;
  const replaced = element.ancestry.find((one) => one.latest !== one);
  return replaced && followPointer(replaced.latest);
}

/** What a click that began on `pressed` clicks, even when a swap replaced it meanwhile. */
function findReleased(pressed: MemoryElement, released: MemoryElement): MemoryElement | undefined {
  if (pressed.isOnPage) return findClicked(pressed, released);
  const latest = pressed.ancestry.find((one) => one.getAttribute("id"))?.latest;
  // Only what has the same id is the same thing for the user.
  if (latest === undefined || !released.ancestry.includes(latest)) return undefined;
  return findClicked(latest, released);
}

const isControl = ({ kind }: MemoryElement): boolean => CONTROL_KINDS.has(kind);

/** The field of a label. */
function findField(document: MemoryDocument, label: MemoryElement): MemoryElement | undefined {
  const id = label.getAttribute("for");
  if (id === null) return label.descendants.find(isControl);
  const field = document.getElementById(id);
  return field !== null && isControl(field) ? field : undefined;
}

/** What a click on `clicked` also clicks, when that is in a label: its field. */
function findLabeled(document: MemoryDocument, clicked: MemoryElement): MemoryElement | undefined {
  const label = clicked.ancestry.find((one) => one.kind === "label" || isControl(one));
  if (label?.kind !== "label") return undefined;
  const field = findField(document, label);
  return field?.isDisabled ? undefined : field;
}

/** What a click did to a checkbox or a radio button, before anything knew of it. */
interface ICheck {
  readonly isChange: boolean;
  readonly undo: () => void;
}

function check(element: MemoryElement): ICheck {
  const { kind, checked } = element;
  if (kind !== "checkbox" && kind !== "radio") return { isChange: false, undo: () => {} };
  const other = element.checkedInGroup;
  element.checked = kind === "radio" || !checked;
  return {
    isChange: element.checked !== checked,
    undo: () => {
      element.checked = checked;
      if (other !== undefined) other.checked = true;
    },
  };
}

/** The person in front of a page in memory: sends what real browsers do, in the same order. */
export class MemoryUser {
  readonly #document: MemoryDocument;
  readonly #isMac: boolean;
  #pointed: MemoryElement;
  #position = { clientX: 0, clientY: 0 };
  /** Where the main button went down, until it goes up. */
  #pressed: MemoryElement | undefined;

  constructor(document: MemoryDocument, isMac: boolean) {
    this.#document = document;
    this.#isMac = isMac;
    this.#pointed = document.body;
  }

  /** What to give to the test for the whole page. */
  get ofPage(): IPageUser {
    return Object.freeze({
      press: (shortcut) => this.#press(readShortcut(shortcut, this.#isMac)),
      pointerMove: (options) => this.#move(options),
      pointerUp: (options) => this.#release(options),
    } satisfies IPageUser);
  }

  /** What to give to the test for `dom`, an element of the document of this user. */
  of(dom: IDomElement): ElementUser {
    const element = dom as MemoryElement;
    const on = <T>(act: () => T): T => {
      this.#pointAt(element);
      return act();
    };
    const user: IElementUser = {
      press: (shortcut) => {
        const keys = readShortcut(shortcut, this.#isMac);
        this.#focus(element);
        return this.#press(keys);
      },
      click: (options) => on(() => this.#click(options)),
      pointerDown: (options) => on(() => this.#hold(options)),
      pointerMove: (options) => on(() => this.#move(options)),
      pointerUp: (options) => on(() => this.#release(options)),
    };
    if (isTextField(element)) {
      const type = (text: string): void => this.#type(element, text);
      return Object.freeze({ ...user, type } satisfies ITextFieldUser);
    }
    if (element.kind === "select") {
      const selectOption = (value: string): void => this.#selectOption(element, value);
      return Object.freeze({ ...user, selectOption } satisfies ISelectUser);
    }
    return Object.freeze(user);
  }

  // ---------------------------------------------------------------- keyboard

  #assertIsOnPage(element: MemoryElement): void {
    if (!element.isOnPage) {
      throw new Error(`This ${element.kind} is not on the page: the user can't see it`);
    }
  }

  #focus(element: MemoryElement): void {
    this.#assertIsOnPage(element);
    if (!element.isFocusable) {
      const reason = element.isDisabled ? "is disabled" : "can't have the focus";
      throw new Error(`This ${element.kind} ${reason}: the user can't use the keyboard on it`);
    }
    element.focus();
  }

  /** The element that the keyboard goes to, now. */
  get #active(): MemoryElement {
    return this.#document.focused ?? this.#document.body;
  }

  #sendKey(type: "keydown" | "keyup", key: string, modifiers: IModifierKeys): boolean {
    return this.#document.send(this.#active, type, { ...modifiers, key, repeat: false });
  }

  /** One key goes down, has its effect, and goes up. */
  #strike(key: string, modifiers: IModifierKeys, write: () => void): boolean {
    const isPrevented = this.#sendKey("keydown", key, modifiers);
    if (!isPrevented) {
      if (key === "Enter") this.#validate(this.#active);
      write();
    }
    this.#sendKey("keyup", key, modifiers);
    return isPrevented;
  }

  /** Enter says that the user is done with an input, not with a text area. */
  #validate(field: MemoryElement): void {
    if (field.kind === "input") this.#document.finishChange(field);
  }

  #press(keys: IShortcutKeys): IUserActionResult {
    const { key: _, ...modifiers } = keys;
    const pressed = MODIFIERS.filter(([modifier]) => keys[modifier]);
    let held = NO_MODIFIER;
    for (const [modifier, key] of pressed) {
      held = { ...held, [modifier]: true };
      this.#sendKey("keydown", key, held);
    }
    const isPrevented = this.#strike(keyValueOf(keys), modifiers, () => {});
    for (const [modifier, key] of pressed.reverse()) {
      held = { ...held, [modifier]: false };
      this.#sendKey("keyup", key, held);
    }
    return resultOf(isPrevented);
  }

  #type(element: MemoryElement, text: string): void {
    assertString("The text", text);
    this.#focus(element);
    for (const character of text) {
      const key = character === "\n" ? "Enter" : character;
      // Typing a capital letter takes Shift.
      const shiftKey = character !== character.toLowerCase();
      this.#strike(key, { ...NO_MODIFIER, shiftKey }, () => this.#write(character));
    }
  }

  /** Writes in the field that has the focus: a listener may have moved it. */
  #write(character: string): void {
    const field = this.#active;
    if (!canWrite(field, character)) return;
    field.type(character);
    this.#sendInput(field);
  }

  #selectOption(element: MemoryElement, value: string): void {
    this.#focus(element);
    const option = element.options.find((one) => one.value === value && !one.isDisabled);
    if (option === undefined) {
      throw new Error(`This select has no option ${describe(value)} that the user can choose`);
    }
    if (element.choose(option)) this.#sendChange(element);
  }

  #sendInput(element: MemoryElement): void {
    element.isChangedByUser = true;
    this.#document.send(element, "input");
  }

  #sendChange(element: MemoryElement): void {
    this.#sendInput(element);
    this.#document.send(element, "change");
  }

  // ---------------------------------------------------------------- pointer

  #pointAt(element: MemoryElement): void {
    this.#assertIsOnPage(element);
    this.#pointed = element;
  }

  /** The element under the pointer: the body, once it was removed. */
  get #target(): MemoryElement {
    return followPointer(this.#pointed) ?? this.#document.body;
  }

  #sendPointer(
    type: "click" | "pointerdown" | "pointermove" | "pointerup",
    target: MemoryElement,
    button: number,
    options: IPointerOptions = {},
  ): boolean {
    const { clientX, clientY } = { ...this.#position, ...options };
    this.#position = { clientX, clientY };
    const { ctrlKey, altKey, shiftKey, metaKey } = { ...NO_MODIFIER, ...options };
    const details = { clientX, clientY, button, ctrlKey, altKey, shiftKey, metaKey };
    return this.#document.send(target, type, details);
  }

  #move(options?: IPointerOptions): IUserActionResult {
    return resultOf(this.#sendPointer("pointermove", this.#target, -1, options));
  }

  #hold(options?: IPointerButtonOptions): IUserActionResult {
    const button = buttonOf(options);
    const target = this.#target;
    const isPrevented = this.#sendPointer("pointerdown", target, button, options);
    if (button === 0) this.#pressed = target;
    if (!isPrevented) {
      this.#document.moveFocus(target.ancestry.find(({ isFocusable }) => isFocusable));
    }
    return resultOf(isPrevented);
  }

  #release(options?: IPointerButtonOptions): IUserActionResult {
    const button = buttonOf(options);
    const isPrevented = this.#sendPointer("pointerup", this.#target, button, options);
    if (button === 0) this.#finishClick(options);
    return resultOf(isPrevented);
  }

  #click(options?: IPointerOptions): IUserActionResult {
    this.#hold({ ...options, button: 0 });
    this.#sendPointer("pointerup", this.#target, 0, options);
    return resultOf(this.#finishClick(options));
  }

  /** Clicks, once the button is up. Returns whether a listener prevented it. */
  #finishClick(options?: IPointerOptions): boolean {
    const clicked = this.#pressed && findReleased(this.#pressed, this.#target);
    this.#pressed = undefined;
    return clicked !== undefined && this.#clickOn(clicked, options);
  }

  #clickOn(clicked: MemoryElement, options?: IPointerOptions): boolean {
    const isPrevented = this.#activate(clicked, options);
    const field = isPrevented ? undefined : findLabeled(this.#document, clicked);
    if (field !== undefined) {
      field.focus();
      this.#activate(field, options);
    }
    return isPrevented;
  }

  /** Sends the click, with what it does to a checkbox or a radio button. */
  #activate(element: MemoryElement, options?: IPointerOptions): boolean {
    const { isChange, undo } = check(element);
    const isPrevented = this.#sendPointer("click", element, 0, options);
    if (isPrevented) undo();
    else if (isChange) this.#sendChange(element);
    return isPrevented;
  }
}
