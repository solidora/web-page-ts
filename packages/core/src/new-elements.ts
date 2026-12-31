import { readNewAttribute } from "./attributes.ts";
import type { DomContent, IDomDocument, IDomElement, IDomValueElement } from "./dom.ts";
import { originOf } from "./element.ts";
import {
  defineListening,
  isListeningMethod,
  type ListeningMethod,
  noteOpen,
  readListening,
} from "./events.ts";
import { tagNameOf } from "./kinds.ts";
import { isCustomName } from "./named-values.ts";
import { type KindAndType, readNewKind } from "./selector.ts";
import type { ElementKind } from "./types.ts";
import { assertFunction, assertObject, assertString, describe } from "./validation.ts";

/** A call of a method that listens. */
interface IListenCall {
  readonly method: ListeningMethod;
  readonly args: readonly unknown[];
}

/** An element to create, once all of it is read: nothing in it is wrong. */
export interface INewElement {
  readonly kind: ElementKind;
  /** What to write in each attribute, by its name in HTML. */
  readonly attributes: ReadonlyMap<string, string>;
  readonly content: NewContent;
  readonly listeners: readonly IListenCall[];
}

/** An element that exists already, and moves. */
interface IMovedElement {
  readonly moved: IDomElement;
}

export type NewContent = readonly (INewElement | IMovedElement | string)[];

/** What a new content can have. */
export interface IContentRules {
  /** The element of the DOM of one of ours, or `undefined` when `item` is something else. */
  readonly findExisting: (item: object) => IDomElement | undefined;
}

const VOID_KINDS: ReadonlySet<string> = new Set([
  "area",
  "br",
  "checkbox",
  "col",
  "embed",
  "hr",
  "img",
  "input",
  "radio",
  "source",
  "track",
  "wbr",
]);

/** @throws {TypeError} If an element of this kind contains nothing. */
export function assertHasContent(kind: string | undefined): void {
  if (kind !== undefined && VOID_KINDS.has(kind)) {
    throw new TypeError(`The kind ${describe(kind)} has no content`);
  }
}

/** The types of an input that have a kind of their own. */
const KINDS_OF_TYPES: Readonly<Record<string, string>> = {
  checkbox: "checkbox",
  number: "input[type='number']",
  radio: "radio",
};

/** @throws {TypeError} If the attribute `type` says something else than the kind. */
function assertType(known: string | undefined, type: unknown): void {
  if (known !== undefined && type !== known) {
    throw new TypeError(`The type of this input is already ${describe(known)}`);
  }
  if (known === undefined && Object.hasOwn(KINDS_OF_TYPES, type as string)) {
    const kind = KINDS_OF_TYPES[type as string];
    throw new TypeError(`Use the kind ${describe(kind)}, not the attribute type`);
  }
}

/** The attribute "type" of a new element, if any. */
function readType([kind, known]: KindAndType, type: unknown): string | undefined {
  if (type === undefined) return known;
  if (tagNameOf(kind) === "input") assertType(known, type);
  return known ?? readNewAttribute(kind, undefined, "type", type);
}

/** The attributes of a new element: `undefined` leaves one out. */
function readAttributes(
  kindAndType: KindAndType,
  attributes: Readonly<Record<string, unknown>>,
): ReadonlyMap<string, string> {
  const texts = new Map<string, string>();
  // The type comes first: what the others can be depends on it.
  const typeText = readType(kindAndType, attributes.type);
  if (typeText !== undefined) texts.set("type", typeText);
  for (const name of Object.keys(attributes)) {
    if (name === "type") continue;
    const text = readNewAttribute(kindAndType[0], typeText, name, attributes[name]);
    if (text !== undefined) texts.set(name, text);
  }
  return texts;
}

/** What `create()`, `add()` and the others give to their function. */
class NewElementBuilder {
  readonly #kind: KindAndType;
  readonly #rules: IContentRules;
  readonly #attributes: Record<string, unknown>;
  readonly #content: NewContent[number][] = [];
  readonly #listeners: IListenCall[] = [];

  constructor(kind: KindAndType, attributes: object, rules: IContentRules) {
    this.#kind = kind;
    this.#rules = rules;
    this.#attributes = { ...attributes };
  }

  withAttribute(...args: readonly [name: string, value?: unknown]): this {
    const [name, value] = args;
    // Without a value, it is set, or empty when it is one of the caller's own.
    const isSet = args.length > 1;
    this.#attributes[name] = isSet ? value : isCustomName(name) ? "" : true;
    return this;
  }

  withText(text: string): this {
    assertString("The text", text);
    return this.addContent([text]);
  }

  with(...args: readonly unknown[]): this {
    return this.addContent(readNewContent(args, this.#rules).content);
  }

  addContent(content: NewContent): this {
    assertHasContent(this.#kind[0]);
    this.#content.push(...content);
    return this;
  }

  listen(method: ListeningMethod, args: readonly unknown[]): this {
    // Only to know at once whether they are right.
    readListening(method, args, false);
    this.#listeners.push({ method, args });
    return this;
  }

  /** What was asked until now. */
  build(): INewElement {
    return {
      kind: this.#kind[0],
      attributes: readAttributes(this.#kind, this.#attributes),
      content: [...this.#content],
      listeners: [...this.#listeners],
    };
  }
}

defineListening(NewElementBuilder.prototype, (builder, method, args) =>
  builder.listen(method, args),
);

/**
 * Reads the kind of an element to create.
 * @throws {TypeError} If it is unknown, or is "body".
 */
function readCreatableKind(kind: unknown): KindAndType {
  const kindAndType = readNewKind(kind);
  if (kindAndType[0] === "body") throw new TypeError("A page has only one body");
  return kindAndType;
}

/**
 * Reads what `create()` and the others take: a kind, its attributes and a function.
 * @throws {TypeError} If any of it is wrong.
 */
export function readByKind(
  [newKind, first, second]: readonly unknown[],
  rules: IContentRules,
): INewElement {
  const kind = readCreatableKind(newKind);
  const isWithoutAttributes = typeof first === "function";
  const attributes = isWithoutAttributes || first === undefined ? {} : first;
  const configure = isWithoutAttributes ? first : second;
  assertObject("The attributes of an element", attributes);
  // Most of the time, there is no function: no builder is then made for it.
  if (configure === undefined) {
    const texts = readAttributes(kind, attributes as Readonly<Record<string, unknown>>);
    return { kind: kind[0], attributes: texts, content: [], listeners: [] };
  }
  assertFunction("What makes the new element", configure);
  const builder = new NewElementBuilder(kind, attributes, rules);
  (configure as (element: NewElementBuilder) => void)(builder);
  return builder.build();
}

/** Adds a listener for each shortcut, e.g. `{ Enter: save }`. */
function addShortcuts(builder: NewElementBuilder, handlers: unknown): void {
  assertObject("onKeyDown", handlers);
  for (const [shortcut, handler] of Object.entries(handlers)) {
    if (handler !== undefined) builder.listen("onKeyDown", [shortcut, handler]);
  }
}

/** Adds the listeners of a declaration, e.g. `{ onClick: open, onKeyDown: { Enter: save } }`. */
function addListener(builder: NewElementBuilder, name: string, handler: unknown): void {
  if (!isListeningMethod(name)) {
    throw new TypeError(
      `A declared element has a kind, attributes, content and on... functions, but no ${describe(name)}`,
    );
  }
  if (handler === undefined) return;
  if (name === "onKeyDown" && typeof handler !== "function") {
    addShortcuts(builder, handler);
    return;
  }
  assertFunction(name, handler);
  builder.listen(name, [handler]);
}

/**
 * Reads an element that is declared as an object.
 * @throws {TypeError} If any of it is wrong.
 */
export function readDeclaration(declaration: object, rules: IContentRules): INewElement {
  const { kind, attributes = {}, content, ...others } = declaration as Record<string, unknown>;
  const kindAndType = readCreatableKind(kind);
  assertObject("The attributes of an element", attributes);
  const builder = new NewElementBuilder(kindAndType, attributes, rules);
  if (content !== undefined) builder.addContent(readList(content, rules));
  for (const [name, handler] of Object.entries(others)) addListener(builder, name, handler);
  return builder.build();
}

/** @throws {TypeError} If `item` is neither one of our elements nor a declaration. */
function readElement(item: unknown, rules: IContentRules): NewContent[number] {
  if (typeof item !== "object" || item === null) {
    throw new TypeError(`A content must be an element, a text or undefined, not ${describe(item)}`);
  }
  const moved = rules.findExisting(item);
  return moved === undefined ? readDeclaration(item, rules) : { moved };
}

/** @throws {TypeError} If `list` is not a list, or something in it is wrong. */
export function readList(list: unknown, rules: IContentRules): NewContent {
  if (!Array.isArray(list)) {
    throw new TypeError(
      `A content must be a list of elements and texts, e.g. [{ kind: "li" }, "text"], not ${describe(list)}`,
    );
  }
  const content: NewContent[number][] = [];
  for (const item of list as readonly unknown[]) {
    if (item !== undefined) {
      content.push(typeof item === "string" ? item : readElement(item, rules));
    }
  }
  return content;
}

/**
 * Reads what `add()` and the others take: a kind, its attributes and a function, or a list.
 * @throws {TypeError} If any of it is wrong.
 */
export function readNewContent(
  args: readonly unknown[],
  rules: IContentRules,
): { readonly content: NewContent; readonly isList: boolean } {
  const [first] = args;
  // Only a kind is a text.
  return typeof first === "string"
    ? { content: [readByKind(args, rules)], isList: false }
    : { content: readList(first, rules), isList: true };
}

/** Every id in `content`: an empty one is none. */
const idsIn = (content: NewContent): readonly string[] =>
  content.flatMap((item) => {
    if (typeof item === "string" || "moved" in item) return [];
    const id = item.attributes.get("id");
    return [...(id ? [id] : []), ...idsIn(item.content)];
  });

/** @throws {TypeError} If `item` is one of our elements: the page of the new body isn't there yet. */
function refuseExisting(item: object): undefined {
  if (originOf(item) !== undefined) {
    throw new TypeError(
      "An element that exists already can't be in the initial body: describe a new one",
    );
  }
}

/** @throws {TypeError} If two elements of `content` have the same id. */
function assertHasNewIds(content: NewContent): void {
  const known = new Set<string>();
  for (const id of idsIn(content)) {
    if (known.has(id)) throw new TypeError(`Two elements have the id ${describe(id)}`);
    known.add(id);
  }
}

/** What `configure` adds to the body: only its content can be described. */
function readBody(configure: (body: object) => void, rules: IContentRules): NewContent {
  const builder = new NewElementBuilder(["body", undefined], {}, rules);
  const body = Object.freeze({
    with: (...args: readonly unknown[]) => {
      builder.with(...args);
      return body;
    },
    withText: (text: string) => {
      builder.withText(text);
      return body;
    },
  });
  configure(body);
  return builder.build().content;
}

/**
 * Reads what the body contains at first: a function, or a list.
 * @throws {TypeError} If any of it is wrong, or two elements have the same id.
 */
export function readInitialBody(initial: unknown): NewContent {
  const rules: IContentRules = { findExisting: refuseExisting };
  const content =
    typeof initial === "function"
      ? readBody(initial as (body: object) => void, rules)
      : readList(initial, rules);
  assertHasNewIds(content);
  return content;
}

/** What creates an element, and what it needs from its page. */
export interface IElementFactory {
  readonly document: IDomDocument;
  /** Prepares an element that exists to move in `parent`. */
  readonly take: (dom: IDomElement, parent: IDomElement) => void;
  /** Adds a listener to a new element. */
  readonly listen: (dom: IDomElement, call: IListenCall) => void;
}

/** What isn't an attribute in the DOM, or that has to be written in another way. */
const isWrittenLater = (kind: ElementKind, name: string): boolean =>
  name === "style" || (name === "value" && (kind === "select" || kind === "textarea"));

/** @throws {TypeError} If a list has no option for its value. */
function setValue(kind: ElementKind, dom: IDomValueElement, value: string | undefined): void {
  if (value === undefined || !isWrittenLater(kind, "value")) return;
  dom.value = value;
  if (kind === "select" && dom.value !== value) {
    throw new TypeError(`This select has no option ${describe(value)}`);
  }
}

function writeAttributes(dom: IDomElement, { kind, attributes }: INewElement): void {
  for (const [name, text] of attributes) {
    if (!isWrittenLater(kind, name)) dom.setAttribute(name, text);
  }
  // Unlike the attribute, this works on a page that forbids the styles written in its HTML.
  const style = attributes.get("style");
  if (style !== undefined) dom.style.cssText = style;
}

/** @throws {TypeError} If a list has no option for its value. */
export function createOne(factory: IElementFactory, element: INewElement): IDomElement {
  const { kind, attributes, content, listeners } = element;
  const dom = factory.document.createElement(tagNameOf(kind));
  if (attributes.size > 0) writeAttributes(dom, element);
  noteOpen(dom);
  if (content.length > 0) dom.append(...createContent(factory, dom, content));
  // A list needs its options first.
  setValue(kind, dom as IDomValueElement, attributes.get("value"));
  for (const call of listeners) factory.listen(dom, call);
  return dom;
}

/**
 * Creates what is new in `content`, to put it in `parent`.
 * @throws {TypeError} If a list has no option for its value.
 */
export const createContent = (
  factory: IElementFactory,
  parent: IDomElement,
  content: NewContent,
): readonly DomContent[] =>
  content.map((item) => {
    if (typeof item === "string") return item;
    if ("moved" in item) {
      factory.take(item.moved, parent);
      return item.moved;
    }
    return createOne(factory, item);
  });
