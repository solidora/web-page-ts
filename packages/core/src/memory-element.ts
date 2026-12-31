import type { DomContent, IDomCheckableElement, IDomStyle } from "./dom.ts";
import { HTML_NAMESPACE, kindOf } from "./kinds.ts";
import { MemoryEventTarget } from "./memory-events.ts";
import { readStyles, splitPriority, writeStyles } from "./styles.ts";
import type { ElementKind } from "./types.ts";

/** What the user acts on: it can have the focus, be disabled and have a label. */
export const CONTROL_KINDS: ReadonlySet<unknown> = new Set<ElementKind>([
  "button",
  "checkbox",
  "input",
  "radio",
  "select",
  "textarea",
]);

/** What the value is until something writes one. */
const INITIAL_VALUES: Readonly<Partial<Record<ElementKind, (element: MemoryElement) => string>>> = {
  input: (element) => element.getAttribute("value") ?? "",
  option: (element) =>
    element.getAttribute("value") ?? element.textContent.trim().replace(/\s+/g, " "),
  select: (element) => element.chosenOption?.value ?? "",
  textarea: (element) => element.textContent,
};

const initialValueOfOthers = (element: MemoryElement): string =>
  element.getAttribute("value") ?? "on";

/** What a field keeps of the value that it is given. */
const CLEAN_VALUES: Readonly<Partial<Record<ElementKind, (value: string) => string>>> = {
  input: (value) => value.replace(/[\r\n]/g, ""),
  textarea: (value) => value.replace(/\r\n?/g, "\n"),
};

/** Gives to a field the value or the state of another one of the same kind. */
function copyValue(from: MemoryElement, to: MemoryElement): void {
  if (from.kind === "checkbox" || from.kind === "radio") to.checked = from.checked;
  // The new list may not have what the user chose: it then keeps its own choice.
  else if (from.kind !== "select" || to.options.some(({ value }) => value === from.value)) {
    to.value = from.value;
  }
}

/** The option that a list has until something chooses one, if any. */
function findInitial(list: MemoryElement): MemoryElement | undefined {
  const selected = list.options.filter((option) => option.hasAttribute("selected"));
  if (list.hasAttribute("multiple")) return selected[0];
  return selected.pop() ?? list.options.find((option) => !option.isDisabled);
}

/** Whether `parent` is a disabled "fieldset" and `field` isn't in its first "legend". */
function disables(parent: MemoryElement, field: MemoryElement): boolean {
  if (parent.localName !== "fieldset" || !parent.hasAttribute("disabled")) return false;
  const legend = parent.descendants.find(
    ({ kind, parentElement }) => kind === "legend" && parentElement === parent,
  );
  return legend === undefined || !field.ancestry.includes(legend);
}

function isInDisabledOptgroup({ parentElement }: MemoryElement): boolean {
  return parentElement?.localName === "optgroup" && parentElement.hasAttribute("disabled");
}

/** Whether a group that `element` is in disables it. */
function isInDisabledGroup(element: MemoryElement): boolean {
  if (element.localName === "option") return isInDisabledOptgroup(element);
  return element.ancestry.some((one) => disables(one, element)) && CONTROL_KINDS.has(element.kind);
}

/** What an element needs of the document that created it. */
export interface IOwnerDocument {
  readonly body: MemoryElement;
  readonly focused: MemoryElement | undefined;
  createElement(name: string): MemoryElement;
  moveFocus(element: MemoryElement | undefined): void;
  /** Takes the focus away from what `element` contains, as it leaves its place. */
  dropFocus(element: MemoryElement): void;
  /** Sends an event that stays on `element`. */
  sendOwn(element: MemoryElement, type: string): void;
}

/** An element can be there twice: as in the DOM, the last place wins. Most often, there is only one. */
const withoutRepeats = (content: readonly DomContent[]): readonly DomContent[] =>
  content.length === 1
    ? content
    : content.filter(
        (item, place) => typeof item === "string" || content.lastIndexOf(item) === place,
      );

const elementsIn = (content: readonly DomContent[]): readonly MemoryElement[] =>
  content.filter((item): item is MemoryElement => typeof item !== "string");

/** The styles of an element, kept in its attribute. */
class MemoryStyle implements IDomStyle {
  readonly #element: MemoryElement;

  constructor(element: MemoryElement) {
    this.#element = element;
  }

  get cssText(): string {
    return this.#element.getAttribute("style") ?? "";
  }

  set cssText(text: string) {
    this.#element.setAttribute("style", writeStyles(readStyles(text)));
  }

  getPropertyValue(name: string): string {
    return splitPriority(readStyles(this.cssText).get(name) ?? "")[0];
  }

  setProperty(name: string, value: string, priority = ""): void {
    const important = priority === "" ? "" : ` !${priority}`;
    const styles = new Map(readStyles(this.cssText));
    this.cssText = writeStyles(styles.set(name, `${value}${important}`));
  }

  removeProperty(name: string): void {
    const styles = new Map(readStyles(this.cssText));
    if (styles.delete(name)) this.cssText = writeStyles(styles);
  }
}

/** An element of the page in memory: what the DOM's does, for the part that ours needs. */
export class MemoryElement extends MemoryEventTarget implements IDomCheckableElement {
  readonly localName: string;
  readonly namespaceURI: string = HTML_NAMESPACE;
  readonly #document: IOwnerDocument;
  readonly #attributes = new Map<string, string>();
  #parent: MemoryElement | null = null;
  /** Changed in place: elements are often added one at a time. */
  readonly #content: (string | MemoryElement)[] = [];
  /** Until it is set, the value of a field comes from its attribute or its text. */
  #value: string | undefined;
  /** Until it is set, the "checked" attribute says it. */
  #checked: boolean | undefined;
  /** Until it is set, a list has its first option. `null`: none. */
  #chosen: MemoryElement | null | undefined;
  /** Whether the user typed, checked or chose something in it. */
  isChangedByUser = false;
  /** The value before what the user wrote since the last "change" event. */
  #valueBefore: string | undefined;
  /** What continues it in the version of the page that replaced it. */
  #successor: MemoryElement | undefined;

  constructor(localName: string, document: IOwnerDocument) {
    super();
    this.localName = localName;
    this.#document = document;
  }

  get style(): IDomStyle {
    return new MemoryStyle(this);
  }

  get kind(): ElementKind {
    // Only our kinds are ever created.
    return kindOf(this) as ElementKind;
  }

  // ---------------------------------------------------------------- tree

  get parentElement(): MemoryElement | null {
    return this.#parent;
  }

  /** The element and its parents. */
  get ancestry(): readonly MemoryElement[] {
    const elements: MemoryElement[] = [this];
    // One list for all the parents: the user's keys and clicks read it many times.
    for (let one = this.#parent; one !== null; one = one.#parent) elements.push(one);
    return elements;
  }

  get isOnPage(): boolean {
    return this.ancestry.includes(this.#document.body);
  }

  get children(): readonly MemoryElement[] {
    return elementsIn(this.#content);
  }

  /** Everything it contains, in page order. */
  get descendants(): readonly MemoryElement[] {
    const all: MemoryElement[] = [];
    this.#addDescendantsTo(all);
    return all;
  }

  #addDescendantsTo(all: MemoryElement[]): void {
    for (const item of this.#content) {
      if (typeof item === "string") continue;
      all.push(item);
      item.#addDescendantsTo(all);
    }
  }

  getElementsByTagName(name: string): readonly MemoryElement[] {
    return this.descendants.filter(({ localName }) => name === "*" || localName === name);
  }

  append(...content: readonly DomContent[]): void {
    this.#insert(this.#content.length, content);
  }

  prepend(...content: readonly DomContent[]): void {
    this.#insert(0, content);
  }

  before(...content: readonly DomContent[]): void {
    const parent = this.#parent!;
    parent.#insert(parent.#content.indexOf(this), content);
  }

  after(...content: readonly DomContent[]): void {
    const parent = this.#parent!;
    parent.#insert(parent.#content.indexOf(this) + 1, content);
  }

  replaceChildren(...content: readonly DomContent[]): void {
    for (const child of this.children) child.remove();
    this.#content.length = 0;
    this.append(...content);
  }

  /** Puts `content` before what is at `index`. What is already here moves. */
  #insert(index: number, content: readonly DomContent[]): void {
    const added = withoutRepeats(content);
    const after = this.#countFrom(index, added);
    const elements = elementsIn(added);
    for (const element of elements) element.remove();
    // What moved from before `index` is gone from there.
    const place = this.#content.length - after;
    this.#content.splice(place, 0, ...(added as readonly (string | MemoryElement)[]));
    for (const element of elements) element.#join(this);
  }

  /** How many items there are from `index` that `added` doesn't move. */
  #countFrom(index: number, added: readonly DomContent[]): number {
    return this.#content
      .slice(index)
      .filter((item) => typeof item === "string" || !added.includes(item)).length;
  }

  #join(parent: MemoryElement): void {
    this.#parent = parent;
    // A checked radio button unchecks those of the group it joins.
    const added: MemoryElement[] = [this];
    this.#addDescendantsTo(added);
    for (const radio of added.filter((one) => one.kind === "radio" && one.checked)) {
      radio.checked = true;
    }
  }

  remove(): void {
    const parent = this.#parent;
    if (parent === null) return;
    this.#document.dropFocus(this);
    parent.#content.splice(parent.#content.indexOf(this), 1);
    this.#parent = null;
  }

  get isConnected(): boolean {
    return this.isOnPage;
  }

  replaceWith(other: MemoryElement): void {
    const parent = this.#parent!;
    other.remove();
    parent.#content[parent.#content.indexOf(this)] = other;
    this.#parent = null;
    other.#join(parent);
  }

  cloneNode(): MemoryElement {
    const clone = this.#document.createElement(this.localName);
    for (const [name, value] of this.#attributes) clone.setAttribute(name, value);
    return clone;
  }

  get textContent(): string {
    return this.#content
      .map((item) => (typeof item === "string" ? item : item.textContent))
      .join("");
  }

  // ---------------------------------------------------------------- attributes

  getAttributeNames(): Iterable<string> {
    return this.#attributes.keys();
  }

  getAttribute(name: string): string | null {
    return this.#attributes.get(name.toLowerCase()) ?? null;
  }

  setAttribute(name: string, value: string): void {
    const lowerCased = name.toLowerCase();
    if (lowerCased === "multiple" || lowerCased === "disabled") this.#keepOption();
    const wasThere = this.#attributes.has(lowerCased);
    this.#attributes.set(lowerCased, value);
    if (!wasThere) this.#tellOpen(lowerCased);
  }

  /** Says that a "details" was opened or closed, once its attribute `name` came or went. */
  #tellOpen(name: string): void {
    if (name === "open" && this.localName === "details") this.#document.sendOwn(this, "toggle");
  }

  /** Keeps the option that the list of this element has now, whatever changes next. */
  #keepOption(): void {
    const list = this.ancestry.find(({ localName }) => localName === "select");
    if (list !== undefined) list.#chosen = list.chosenOption;
  }

  removeAttribute(name: string): void {
    const lowerCased = name.toLowerCase();
    if (this.#attributes.delete(lowerCased)) this.#tellOpen(lowerCased);
  }

  hasAttribute(name: string): boolean {
    return this.getAttribute(name) !== null;
  }

  // ---------------------------------------------------------------- value

  get value(): string {
    const initialValueOf = INITIAL_VALUES[this.kind] ?? initialValueOfOthers;
    return this.#value ?? initialValueOf(this);
  }

  set value(value: string) {
    const clean = CLEAN_VALUES[this.kind];
    if (clean !== undefined) this.#value = clean(value);
    else if (this.kind === "select") this.#chosen = this.#findOption(value);
    else this.setAttribute("value", value);
  }

  #findOption(value: string): MemoryElement | null {
    return this.options.find((option) => option.value === value) ?? null;
  }

  /** Adds what the user types at the end of the value. */
  type(text: string): void {
    this.#valueBefore ??= this.value;
    this.value += text;
  }

  /** Whether the user changed the value since the last time that this was called. */
  finishChange(): boolean {
    const before = this.#valueBefore;
    this.#valueBefore = undefined;
    return before !== undefined && before !== this.value;
  }

  /** The options of a list. */
  get options(): readonly MemoryElement[] {
    return this.getElementsByTagName("option");
  }

  get chosenOption(): MemoryElement | null | undefined {
    const chosen = this.#chosen;
    if (chosen === null || (chosen !== undefined && this.options.includes(chosen))) return chosen;
    return findInitial(this);
  }

  /** Chooses one of the options. Returns whether it wasn't chosen yet. */
  choose(option: MemoryElement): boolean {
    if (this.chosenOption === option) return false;
    this.#chosen = option;
    return true;
  }

  get checked(): boolean {
    return this.#checked ?? this.hasAttribute("checked");
  }

  set checked(checked: boolean) {
    this.#checked = checked;
    if (checked) for (const other of this.#radioGroup) other.#checked = false;
  }

  /** The other radio buttons that can't be checked at the same time. */
  get #radioGroup(): readonly MemoryElement[] {
    const name = this.getAttribute("name");
    if (this.kind !== "radio" || !name) return [];
    const { ancestry } = this;
    const formOf = (element: MemoryElement): MemoryElement | undefined =>
      element.ancestry.find(({ localName }) => localName === "form");
    const form = formOf(this);
    return ancestry[ancestry.length - 1].descendants.filter(
      (other) =>
        other !== this &&
        other.kind === "radio" &&
        other.getAttribute("name") === name &&
        formOf(other) === form,
    );
  }

  /** The radio button of the same group that is checked. */
  get checkedInGroup(): MemoryElement | undefined {
    return this.#radioGroup.find(({ checked }) => checked);
  }

  // ---------------------------------------------------------------- swap

  /** What the user finds at the place of this element, now. */
  get latest(): MemoryElement {
    return this.#successor?.latest ?? this;
  }

  /** Gives its place to `next`, if any, with what the user did here. */
  giveWay(next: MemoryElement | undefined): void {
    if (next === undefined) return;
    this.#successor = next;
    if (!this.isChangedByUser) return;
    next.isChangedByUser = true;
    copyValue(this, next);
    next.#valueBefore = this.#valueBefore;
  }

  // ---------------------------------------------------------------- focus

  /** The "details" that this element opens and closes: it is its first "summary". */
  get opened(): MemoryElement | undefined {
    const parent = this.#parent;
    if (this.localName !== "summary" || parent?.localName !== "details") return undefined;
    return parent.children.find(({ localName }) => localName === "summary") === this
      ? parent
      : undefined;
  }

  get isLink(): boolean {
    return this.localName === "a" && this.hasAttribute("href");
  }

  get isDisabled(): boolean {
    return this.hasAttribute("disabled") || isInDisabledGroup(this);
  }

  get isFocusable(): boolean {
    if (!this.isOnPage) return false;
    if (CONTROL_KINDS.has(this.kind)) return !this.isDisabled;
    if (this.opened !== undefined) return true;
    return this.hasAttribute("tabindex") || this.isLink;
  }

  focus(): void {
    if (this.isFocusable) this.#document.moveFocus(this);
  }

  blur(): void {
    if (this.#document.focused === this) this.#document.moveFocus(undefined);
  }
}
