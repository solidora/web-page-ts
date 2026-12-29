import type { IDomDocument, IDomElement, IDomValueElement } from "./dom.ts";
import { tagNameOf } from "./kinds.ts";
import { type KindAndType, readNewKind } from "./selector.ts";
import type { CreatableElementKind, ElementKind, SelectableElements, TypedInput } from "./types.ts";
import {
  assertClassName,
  assertName,
  assertObject,
  assertString,
  configureWith,
  describe,
} from "./validation.ts";

/** What only some kinds have, in `ElementOptions`. */
type OwnKey = "value" | "checked" | "disabled";

/** How an element is at first. */
export type ElementOptions<K extends ElementKind | TypedInput = ElementKind> = {
  /** Only one element can have it. */
  readonly id?: string;
  /** Its own text, before the elements that it contains. */
  readonly textContent?: string;
  readonly classNames?: readonly string[];
  /** Its other attributes, e.g. `{ href: "/help" }`. */
  readonly attributes?: Readonly<Record<string, string>>;
} & {
  readonly [P in OwnKey & keyof SelectableElements[K]]?: SelectableElements[K][P];
};

/** Declares what the body, or an element, contains at first, in order. */
export interface IInitialElements {
  /**
   * Adds an element, e.g. `withElement("input", { id: "name", value: "Ada" })`. Its kind can have
   * the type of an input: `withElement("input[type='number']", { id: "age" })`. `configure` declares
   * what it contains: `withElement("ul", {}, (list) => list.withElement("li"))`.
   * @throws {TypeError} If any of it is invalid, or `configure` is not a function returning what it
   * was given.
   */
  withElement<K extends CreatableElementKind | TypedInput>(
    kind: K,
    options?: ElementOptions<K>,
    configure?: (element: IInitialElements) => IInitialElements,
  ): IInitialElements;
}

/** An element to create, once read. */
interface IInitialElement {
  readonly kind: ElementKind;
  readonly attributes: ReadonlyMap<string, string>;
  readonly textContent: string;
  readonly value: string | undefined;
  readonly elements: readonly IInitialElement[];
}

const OWN_KEYS: Readonly<Record<OwnKey, ReadonlySet<ElementKind>>> = {
  value: new Set(["button", "input", "option", "radio", "select", "textarea"]),
  checked: new Set(["checkbox", "radio"]),
  disabled: new Set([
    "button",
    "checkbox",
    "fieldset",
    "input",
    "optgroup",
    "option",
    "radio",
    "select",
    "textarea",
  ]),
};

/** Attributes that have an option of their own, or none as the kind says it. */
const RESERVED_ATTRIBUTES: Readonly<Partial<Record<string, string>>> = {
  id: "the option id",
  class: "the option classNames",
  value: "the option value",
  checked: "the option checked",
  disabled: "the option disabled",
};

type AllOptions = Omit<ElementOptions, OwnKey> & {
  readonly value?: unknown;
  readonly checked?: unknown;
  readonly disabled?: unknown;
};

function assertOwnKeys(kind: ElementKind, options: AllOptions): void {
  for (const [key, kinds] of Object.entries(OWN_KEYS)) {
    if (options[key as OwnKey] !== undefined && !kinds.has(kind)) {
      throw new TypeError(`The kind ${describe(kind)} has no option ${key}`);
    }
  }
}

/** @throws {TypeError} If the attribute `type` would change what the kind says. */
function assertType([kind, known]: KindAndType, type: string): void {
  if (tagNameOf(kind) !== kind || /^(checkbox|radio)$/i.test(type)) {
    throw new TypeError('Use the kind "checkbox" or "radio", not the attribute type');
  }
  if (known !== undefined) {
    throw new TypeError(`The type of this input is already ${describe(known)}`);
  }
}

function assertAttribute(kind: KindAndType, name: string, value: unknown): void {
  assertString(`The attribute ${name}`, value);
  const reserved = RESERVED_ATTRIBUTES[name];
  if (reserved !== undefined) throw new TypeError(`Use ${reserved}, not the attribute ${name}`);
  if (name === "type") assertType(kind, value);
}

const flag = (isSet: unknown): string | undefined => (isSet === true ? "" : undefined);

/** The attributes that the kind and the options of their own say. */
function readOwnAttributes(
  [, type]: KindAndType,
  { id, classNames = [], disabled, checked }: AllOptions,
): Readonly<Record<string, string | undefined>> {
  if (id !== undefined) assertName("The option id", id);
  classNames.forEach(assertClassName);
  return {
    type,
    id,
    class: classNames.join(" ") || undefined,
    disabled: flag(disabled),
    checked: flag(checked),
  };
}

function readAttributes(kind: KindAndType, options: AllOptions): ReadonlyMap<string, string> {
  const read = new Map<string, string>();
  for (const [name, value] of Object.entries(readOwnAttributes(kind, options))) {
    if (value !== undefined) read.set(name, value);
  }
  for (const [key, value] of Object.entries(options.attributes ?? {})) {
    const name = key.toLowerCase();
    assertAttribute(kind, name, value);
    read.set(name, value);
  }
  return read;
}

/** What `withInitialBody()` and `withElement()` give to their function. */
class InitialElements implements IInitialElements {
  readonly #elements: IInitialElement[] = [];

  withElement(newKind: unknown, options: unknown = {}, configure?: unknown): this {
    const kindAndType = readNewKind(newKind);
    const [kind] = kindAndType;
    if (kind === "body") throw new TypeError("A page has only one body");
    assertObject("The options of an element", options);
    const all = options as AllOptions;
    assertOwnKeys(kind, all);
    const { textContent = "", value } = all;
    assertString("The option textContent", textContent);
    if (value !== undefined) assertString("The option value", value);
    this.#elements.push({
      kind,
      attributes: readAttributes(kindAndType, all),
      textContent,
      value,
      elements:
        configure === undefined
          ? []
          : readElements(
              "withElement()",
              configure,
              '(list) => list.withElement("li", { textContent: "Buy bread" })',
            ),
    });
    return this;
  }

  /** What was declared until now. */
  get declared(): readonly IInitialElement[] {
    return [...this.#elements];
  }
}

/**
 * What `configure` declares.
 * @throws {TypeError} If it is not a function returning what it was given.
 */
export function readElements(
  method: string,
  configure: unknown,
  example: string,
): readonly IInitialElement[] {
  return configureWith(method, configure, new InitialElements(), example).declared;
}

/** @throws {TypeError} If a list has no option for its declared value. */
function setValue(kind: ElementKind, element: IDomValueElement, value: string): void {
  // As HTML writes it: the code can change the value, and still read the attribute.
  if (kind === "input") element.setAttribute("value", value);
  else element.value = value;
  if (kind === "select" && element.value !== value) {
    throw new TypeError(`This select has no option ${describe(value)}`);
  }
}

function assertIsNewId(document: IDomDocument, id: string | undefined): void {
  if (id !== undefined && document.getElementById(id) !== null) {
    throw new TypeError(`Two elements have the id ${describe(id)}`);
  }
}

/**
 * Creates `elements` in `parent`.
 * @throws {TypeError} If two elements have the same id, or a list has no option for its value.
 */
export function createInitialElements(
  document: IDomDocument,
  parent: IDomElement,
  elements: readonly IInitialElement[],
): void {
  for (const initial of elements) {
    const element = document.createElement(tagNameOf(initial.kind));
    assertIsNewId(document, initial.attributes.get("id"));
    for (const [name, value] of initial.attributes) element.setAttribute(name, value);
    element.textContent = initial.textContent;
    parent.append(element);
    createInitialElements(document, element, initial.elements);
    if (initial.value !== undefined) {
      setValue(initial.kind, element as IDomValueElement, initial.value);
    }
  }
}
