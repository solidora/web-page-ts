import type { IDomElement } from "./dom.ts";
import type { EventDetails } from "./memory-events.ts";
import type { MemoryDocument } from "./memory-document.ts";
import { CONTROL_KINDS, type MemoryElement } from "./memory-element.ts";
import type { ISize, PointerButton } from "./event-types.ts";
import { FAILING_KINDS, LOADING_KINDS } from "./event-definitions.ts";
import type { MemoryView } from "./memory-view.ts";
import {
  type IModifierKeys,
  type IShortcutKeys,
  keyValueOf,
  NO_MODIFIER,
  readShortcut,
} from "./shortcut.ts";
import type {
  ActionName,
  ElementActor,
  IActionResult,
  IPointerOptions,
  PageActionName,
  PageActor,
  PointerButtonOptions,
} from "./actor-types.ts";
import { actorOf, type Performers } from "./actor.ts";
import { assertObject, assertString, describe } from "./validation.ts";
import { NOTHING_SELECTED } from "./view.ts";

/** @throws {TypeError} If a side isn't a number of pixels. */
function readSize(size: ISize): ISize {
  assertObject("The size", size);
  const { width, height } = size;
  for (const side of [width, height]) {
    if (!Number.isFinite(side) || side < 0) {
      throw new TypeError(
        `The width and the height must be numbers of pixels, not ${describe(side)}`,
      );
    }
  }
  return Object.freeze({ width, height });
}

const isSamePath = (one: readonly unknown[], other: readonly unknown[]): boolean =>
  one.length === other.length && one.every((item, index) => item === other[index]);

/** The key of each modifier, in the order in which the actor presses them. */
const MODIFIERS = [
  ["ctrlKey", "Control"],
  ["metaKey", "Meta"],
  ["altKey", "Alt"],
  ["shiftKey", "Shift"],
] as const;

const resultOf = (isBrowserActionSkipped: boolean): IActionResult =>
  Object.freeze({ isBrowserActionSkipped });

const isTextField = ({ kind }: MemoryElement): boolean => kind === "input" || kind === "textarea";

const BUTTONS: Readonly<Record<Exclude<PointerButton, "extra">, number>> = {
  primary: 0,
  middle: 1,
  secondary: 2,
};

/** The number in the DOM of the button that a test names. */
function buttonOf({ button = "primary", buttonNumber }: PointerButtonOptions = {}): number {
  if (button === "extra") {
    if (Number.isInteger(buttonNumber) && buttonNumber! > 3) return buttonNumber! - 1;
    throw new TypeError(
      `The buttonNumber of an "extra" button must be a whole number over 3, not ${describe(buttonNumber)}`,
    );
  }
  if (Object.hasOwn(BUTTONS, button)) return BUTTONS[button];
  throw new TypeError(
    `The button must be "primary", "middle", "secondary" or "extra", not ${describe(button)}`,
  );
}

/** The "details" that a click on `clicked` opens or closes, unless a control is in between. */
function findOpened(clicked: MemoryElement): MemoryElement | undefined {
  const first = clicked.ancestry.find(
    (one) => one.opened !== undefined || isControl(one) || one.isLink,
  );
  return first?.opened;
}

/** Opens or closes a "details", if any. */
function toggle(details: MemoryElement | undefined): void {
  if (details?.hasAttribute("open")) details.removeAttribute("open");
  else details?.setAttribute("open", "");
}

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
  // Only what has the same id is the same thing for the actor.
  if (latest === undefined || !released.ancestry.includes(latest)) return undefined;
  return findClicked(latest, released);
}

const isControl = ({ kind }: MemoryElement): boolean => CONTROL_KINDS.has(kind);

/**
 * The text to select in `element`: all of it by default.
 * @throws {Error} If it hasn't this text.
 */
function readPart(element: MemoryElement, part?: string): string {
  const all = isTextField(element) ? element.value : element.textContent;
  const text = part ?? all;
  assertString("The text", text);
  if (all.includes(text)) return text;
  throw new Error(`This ${element.kind} hasn't the text ${describe(text)}`);
}

/** Whether pressing the pointer on it keeps the text that is selected, as Chrome and Firefox do. */
const keepsSelection = (element: MemoryElement): boolean =>
  element.isLink || (isControl(element) && !isTextField(element));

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
export class MemoryActor {
  readonly #document: MemoryDocument;
  readonly #view: MemoryView;
  readonly #isMac: boolean;
  #pointed: MemoryElement;
  /** What the pointer is over: an element and its parents. */
  #entered: readonly MemoryElement[];
  #position = { x: 0, y: 0 };
  /** Where the main button went down, until it goes up. */
  #pressed: MemoryElement | undefined;

  constructor(document: MemoryDocument, view: MemoryView, isMac: boolean) {
    this.#document = document;
    this.#view = view;
    this.#isMac = isMac;
    this.#pointed = document.body;
    this.#entered = [document.body];
  }

  /** What to give to the test for the whole page. */
  get ofPage(): PageActor {
    return actorOf<PageActionName>("the page", {
      press: (shortcut) => this.#press(readShortcut(shortcut, this.#isMac)),
      pointerMove: (options) => this.#move(options),
      pointerUp: (options) => this.#release(options),
      pointerLeave: (options) => this.#leavePage(options),
      resize: (size) => this.#view.resize(readSize(size)),
      hide: () => this.#view.setVisible(false),
      show: () => this.#view.setVisible(true),
      leave: () => Object.freeze({ isConfirmationAsked: this.#view.leave() }),
    } satisfies Performers<PageActionName>);
  }

  /** What to give to the test for `dom`, an element of the document of this actor. */
  of(dom: IDomElement): ElementActor {
    const element = dom as MemoryElement;
    const on = <T>(act: () => T): T => {
      this.#pointAt(element);
      return act();
    };
    return actorOf<ActionName>(`this ${element.kind}`, {
      press: (shortcut) => {
        const keys = readShortcut(shortcut, this.#isMac);
        this.#focus(element);
        return this.#press(keys);
      },
      click: (options) => on(() => this.#click(options)),
      pointerDown: (options) => on(() => this.#hold(options)),
      pointerMove: (options) => on(() => this.#move(options)),
      pointerUp: (options) => on(() => this.#release(options)),
      selectText: (text) => this.#selectText(element, text),
      resize: (size) => {
        this.#assertIsOnPage(element);
        this.#view.resizeElement(element, readSize(size));
      },
      ...this.#actionsOfField(element),
      ...this.#loadingOf(element),
    });
  }

  /** What the actor can do on a field. */
  #actionsOfField(element: MemoryElement): Partial<Performers<ActionName>> {
    if (isTextField(element)) return { type: (text) => this.#type(element, text) };
    if (element.kind !== "select") return {};
    return { selectOption: (value) => this.#selectOption(element, value) };
  }

  /** What the actor can say of an element that loads something. */
  #loadingOf(element: MemoryElement): Partial<Performers<ActionName>> {
    return {
      ...(LOADING_KINDS.includes(element.kind) && { load: () => this.#tell(element, "load") }),
      ...(FAILING_KINDS.includes(element.kind) && {
        failToLoad: () => this.#tell(element, "error"),
      }),
    };
  }

  #tell(element: MemoryElement, type: "load" | "error"): void {
    this.#assertIsOnPage(element);
    this.#document.sendOwn(element, type);
  }

  // ---------------------------------------------------------------- selection

  #selectText(element: MemoryElement, part?: string): void {
    this.#assertIsOnPage(element);
    const text = readPart(element, part);
    if (isTextField(element)) this.#focus(element);
    this.#view.select(text === "" ? NOTHING_SELECTED : { text, holder: element });
  }

  #unselect(): void {
    if (this.#view.selected.text !== "") this.#view.select(NOTHING_SELECTED);
  }

  // ---------------------------------------------------------------- keyboard

  #assertIsOnPage(element: MemoryElement): void {
    if (!element.isOnPage) {
      throw new Error(`This ${element.kind} is not on the page: the actor can't see it`);
    }
  }

  #focus(element: MemoryElement): void {
    this.#assertIsOnPage(element);
    if (!element.isFocusable) {
      const reason = element.isDisabled ? "is disabled" : "can't have the focus";
      throw new Error(`This ${element.kind} ${reason}: the actor can't use the keyboard on it`);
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

  /** Enter says that the actor is done with an input, not with a text area. */
  #validate(field: MemoryElement): void {
    if (field.kind === "input") this.#document.finishChange(field);
  }

  #press(keys: IShortcutKeys): IActionResult {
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
    this.#unselect();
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
      throw new Error(`This select has no option ${describe(value)} that the actor can choose`);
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

  /** Goes to the position and to the element of `options`: what is left and entered knows it. */
  #enter(options: IPointerOptions = {}): MemoryElement {
    this.#position = { ...this.#position, ...options.position };
    const target = this.#target;
    const entered = target.ancestry;
    // Most of the time, nothing is left or entered.
    if (isSamePath(entered, this.#entered)) return target;
    const before = this.#entered;
    this.#entered = entered;
    this.#tellPath(before, entered, this.#detailsOf(-1, options));
    return this.#target;
  }

  #tellPath(
    before: readonly MemoryElement[],
    entered: readonly MemoryElement[],
    details: EventDetails,
  ): void {
    const left = before.filter((one) => one.isOnPage && !entered.includes(one));
    for (const one of left) this.#document.sendOwn(one, "pointerleave", details);
    const added = entered.filter((one) => !before.includes(one));
    for (const one of added.reverse()) this.#document.sendOwn(one, "pointerenter", details);
  }

  #leavePage(options: IPointerOptions = {}): void {
    this.#position = { ...this.#position, ...options.position };
    const before = this.#entered;
    this.#pointed = this.#document.body;
    this.#entered = [];
    this.#tellPath(before, [], this.#detailsOf(-1, options));
  }

  #detailsOf(button: number, { modifiers = {} }: IPointerOptions): EventDetails {
    const { control = false, alt = false, shift = false, meta = false } = modifiers;
    return {
      clientX: this.#position.x,
      clientY: this.#position.y,
      button,
      ctrlKey: control,
      altKey: alt,
      shiftKey: shift,
      metaKey: meta,
    };
  }

  #sendPointer(
    type: "click" | "pointerdown" | "pointermove" | "pointerup",
    target: MemoryElement,
    button: number,
    options: IPointerOptions = {},
  ): boolean {
    return this.#document.send(target, type, this.#detailsOf(button, options));
  }

  #move(options?: IPointerOptions): IActionResult {
    return resultOf(this.#sendPointer("pointermove", this.#enter(options), -1, options));
  }

  #hold(options?: PointerButtonOptions): IActionResult {
    const button = buttonOf(options);
    const target = this.#enter(options);
    const isPrevented = this.#sendPointer("pointerdown", target, button, options);
    if (button === 0) this.#pressed = target;
    if (!isPrevented) this.#focusPressed(target);
    return resultOf(isPrevented);
  }

  #focusPressed({ ancestry }: MemoryElement): void {
    if (!ancestry.some(keepsSelection)) this.#unselect();
    this.#document.moveFocus(ancestry.find(({ isFocusable }) => isFocusable));
  }

  #release(options?: PointerButtonOptions): IActionResult {
    const button = buttonOf(options);
    const isPrevented = this.#sendPointer("pointerup", this.#enter(options), button, options);
    if (button === 0) this.#finishClick(options);
    return resultOf(isPrevented);
  }

  #click(options?: IPointerOptions): IActionResult {
    // Whatever button a test without types gives: only the primary one clicks.
    this.#hold({ ...options, button: "primary", buttonNumber: undefined });
    this.#sendPointer("pointerup", this.#enter(options), 0, options);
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
    if (isPrevented) return true;
    toggle(findOpened(clicked));
    const field = findLabeled(this.#document, clicked);
    if (field !== undefined) {
      field.focus();
      this.#activate(field, options);
    }
    return false;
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
