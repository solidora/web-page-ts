import { createAria, defineAttributes } from "./attributes.ts";
import type { IAriaAttributes } from "./aria-types.ts";
import { createClasses } from "./classes.ts";
import type { IDomCheckableElement, IDomDocument, IDomElement, IDomValueElement } from "./dom.ts";
import { listen } from "./events.ts";
import type { IEventListener } from "./event-types.ts";
import type { IClasses, ICustomAttributes, IStyle } from "./facet-types.ts";
import { createCustomAttributes, createStyle } from "./named-values.ts";
import type { IEventContext } from "./watched-events.ts";
import { ANY_NUMBER } from "./number-types.ts";
import type { Placing } from "./placing.ts";
import type {
  AnyElement,
  ElementKind,
  IElementFilter,
  IInsideFilter,
  IPreparedSwap,
  WebPageElements,
} from "./types.ts";
import { assertObject, assertString, describe } from "./validation.ts";

/** What an element needs from its page. */
export interface IElementContext extends IEventContext {
  readonly placing: Placing;
  /** Every element that `selector` finds in `root`. With a `filter`, it is a kind. */
  readonly elementsIn: (
    root: IDomElement,
    selector: string,
    filter: IElementFilter | undefined,
  ) => readonly AnyElement[];
  /** Our elements among what `parent` directly contains. */
  readonly elementsOf: (parent: IDomElement) => readonly AnyElement[];
  /** Whether `selector` finds `dom`. */
  readonly matches: (dom: IDomElement, selector: string) => boolean;
  /** `from` or its nearest parent of this kind. */
  readonly closestTo: <K extends ElementKind>(
    from: IDomElement,
    kind: K,
  ) => WebPageElements[K] | undefined;
  /** Takes `dom` off the page, if the page allows it. */
  readonly remove: (dom: IDomElement) => void;
  /** Prepares a new version of `dom`, which is of this kind. */
  readonly prepareSwap: (
    dom: IDomElement,
    kind: ElementKind,
    prepare: (next: never) => unknown,
  ) => Promise<IPreparedSwap<AnyElement>>;
  /** Lets `dom` have the focus at once, if a swap has just shown it. */
  readonly finishSwap: (dom: IDomElement) => void;
}

const readValue = (dom: IDomValueElement): string => dom.value;

function writeValue(dom: IDomValueElement, value: string): void {
  assertString("The value", value);
  dom.value = value;
}

function writeNumber(dom: IDomValueElement, value: string | number | undefined): void {
  if (!ANY_NUMBER.accepts(value)) {
    throw new TypeError(`The value must be ${ANY_NUMBER.expected}, not ${describe(value)}`);
  }
  dom.value = String(value ?? "");
}

/** What an element contains. */
class Content {
  readonly #dom: IDomElement;
  readonly #context: IElementContext;

  constructor(dom: IDomElement, context: IElementContext) {
    this.#dom = dom;
    this.#context = context;
  }

  get text(): string {
    return this.#dom.textContent as string;
  }

  set text(text: string) {
    assertString("The text", text);
    this.replaceWith(text === "" ? [] : [text]);
  }

  add(...args: readonly unknown[]): AnyElement | undefined {
    return this.addAt("end", ...args);
  }

  addAt(place: unknown, ...args: readonly unknown[]): AnyElement | undefined {
    return this.#context.placing.addAt(this.#dom, place, args);
  }

  addText(text: string): void {
    this.#context.placing.addText(this.#dom, text);
  }

  replaceWith(content: unknown): void {
    this.#context.placing.replace(this.#dom, content);
  }

  clear(): void {
    this.replaceWith([]);
  }

  getAll(): readonly AnyElement[] {
    return this.#context.elementsOf(this.#dom);
  }
}

/** @throws {TypeError} If `level` is not one. */
function assertLevel(level: unknown): void {
  if (level !== "children" && level !== "descendants") {
    throw new TypeError(`The level must be "children" or "descendants", not ${describe(level)}`);
  }
}

/** Where one of our elements comes from. */
interface IOrigin {
  readonly dom: IDomElement;
  readonly document: IDomDocument;
}

/** An element of any kind, on the DOM's. */
class WebPageElement<TDom extends IDomElement = IDomElement> {
  readonly kind: ElementKind;
  /** Made at once: test runners tell elements apart by it. */
  readonly classes: IClasses;
  declare readonly dom: TDom;
  readonly #context: IElementContext;
  #content: Content | undefined;
  #style: IStyle | undefined;
  #attributes: ICustomAttributes | undefined;
  #aria: IAriaAttributes | undefined;

  constructor(kind: ElementKind, dom: TDom, context: IElementContext) {
    this.kind = kind;
    this.classes = createClasses(dom);
    this.#context = context;
    // Test runners print what is enumerable: this one would show the whole page.
    Object.defineProperty(this, "dom", { value: dom });
  }

  /** The DOM's element of `item`, and its document: `undefined` if it isn't one of ours. */
  static originOf(item: object): IOrigin | undefined {
    return #context in item ? { dom: item.dom, document: item.#context.document } : undefined;
  }

  get content(): Content {
    return (this.#content ??= new Content(this.dom, this.#context));
  }

  get style(): IStyle {
    return (this.#style ??= createStyle(this.dom));
  }

  get attributes(): ICustomAttributes {
    return (this.#attributes ??= createCustomAttributes(this.dom));
  }

  get aria(): IAriaAttributes {
    return (this.#aria ??= createAria(this.dom));
  }

  focus(): void {
    this.#context.finishSwap(this.dom);
    this.dom.focus();
  }

  unfocus(): void {
    this.dom.blur();
  }

  remove(): void {
    this.#context.remove(this.dom);
  }

  addSiblingAt(place: unknown, ...args: readonly unknown[]): AnyElement | undefined {
    return this.#context.placing.addSiblingAt(this.dom, place, args);
  }

  prepareSwap(prepare: (next: never) => unknown): Promise<IPreparedSwap<AnyElement>> {
    return this.#context.prepareSwap(this.dom, this.kind, prepare);
  }

  matches(selector: string): boolean {
    return this.#context.matches(this.dom, selector);
  }

  closest(kind: ElementKind): AnyElement | undefined {
    return this.#context.closestTo(this.dom, kind);
  }

  getAll(selector: string, options: IInsideFilter = {}): readonly AnyElement[] {
    assertObject("The filter", options);
    const { level = "descendants", ...filter } = options;
    assertLevel(level);
    const isFiltered = Object.keys(filter).length > 0;
    const all = this.#context.elementsIn(this.dom, selector, isFiltered ? filter : undefined);
    if (level === "descendants") return all;
    const children = new Set(this.#context.elementsOf(this.dom));
    return all.filter((element) => children.has(element));
  }

  on(listening: unknown): IEventListener {
    return listen(this.dom, this.#context, listening);
  }
}

class ValueElement extends WebPageElement<IDomValueElement> {
  get value(): string {
    return readValue(this.dom);
  }

  set value(value: string) {
    writeValue(this.dom, value);
  }
}

class InputElement extends WebPageElement<IDomValueElement> {
  get #isNumber(): boolean {
    return this.dom.getAttribute("type")?.toLowerCase() === "number";
  }

  get value(): string | number | undefined {
    const { value } = this.dom;
    return this.#isNumber ? ANY_NUMBER.read(value) : value;
  }

  set value(value: string | number | undefined) {
    if (this.#isNumber) writeNumber(this.dom, value);
    else writeValue(this.dom, value as string);
  }
}

class OptionElement extends ValueElement {
  get label(): string {
    return this.dom.getAttribute("label") || this.dom.textContent!.trim().replace(/\s+/g, " ");
  }

  set label(label: string) {
    assertString("The label", label);
    this.dom.setAttribute("label", label);
  }
}

class CheckboxElement extends WebPageElement<IDomCheckableElement> {
  get checked(): boolean {
    return this.dom.checked;
  }

  set checked(checked: boolean) {
    this.dom.checked = checked;
  }
}

class RadioElement extends CheckboxElement {
  get value(): string {
    return readValue(this.dom);
  }

  set value(value: string) {
    writeValue(this.dom, value);
  }
}

/** Takes the DOM's element of its kind. */
type ElementClass = new (kind: ElementKind, dom: never, context: IElementContext) => WebPageElement;

/** The classes of the kinds that have more than attributes. */
const BASES: Readonly<Partial<Record<ElementKind, ElementClass>>> = {
  checkbox: CheckboxElement,
  input: InputElement,
  option: OptionElement,
  radio: RadioElement,
  select: ValueElement,
  textarea: ValueElement,
};

const classes = new Map<ElementKind, ElementClass>();

/** The class of a kind, with a property for each of its attributes: made when it is needed. */
function classOf(kind: ElementKind): ElementClass {
  let known = classes.get(kind);
  if (known === undefined) {
    known = class extends (BASES[kind] ?? WebPageElement) {};
    defineAttributes(known.prototype as WebPageElement, kind);
    classes.set(kind, known);
  }
  return known;
}

/** Our element for `dom`, which is of this kind. */
export function createElement(
  kind: ElementKind,
  dom: IDomElement,
  context: IElementContext,
): AnyElement {
  const Class = classOf(kind);
  return new Class(kind, dom as never, context) as unknown as AnyElement;
}

export const originOf = (item: object): IOrigin | undefined => WebPageElement.originOf(item);
