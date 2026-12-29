import { defineAttributes } from "./attributes.ts";
import { createClassList } from "./class-list.ts";
import type { IDomCheckableElement, IDomElement, IDomValueElement } from "./dom.ts";
import { ElementEventReceiver, type IEventContext } from "./event-receiver.ts";
import { inputKindOf } from "./kinds.ts";
import type { ElementSelector, SelectedKind } from "./selector-types.ts";
import type {
  AnyElement,
  ElementKind,
  IClassList,
  IElementFilter,
  SelectableElements,
  WebPageElements,
} from "./types.ts";
import { assertName, assertString } from "./validation.ts";

/** What an element needs from its page. */
export interface IElementContext extends IEventContext {
  /** Every element that `selector` finds in `root`. With a `filter`, it is a kind. */
  readonly elementsIn: (
    root: IDomElement,
    selector: string,
    filter: IElementFilter | undefined,
  ) => readonly AnyElement[];
  /** `from` or its nearest parent of this kind. */
  readonly closestTo: <K extends ElementKind>(
    from: IDomElement,
    kind: K,
  ) => WebPageElements[K] | undefined;
  /** Adds `children` to `parent`, if the page allows it. */
  readonly append: (parent: IDomElement, children: readonly unknown[]) => void;
  /** Takes `dom` off the page, if the page allows it. */
  readonly remove: (dom: IDomElement) => void;
}

/** @throws {TypeError} If this attribute would make another kind of an input. */
function assertKeepsKind(
  kind: ElementKind,
  dom: IDomElement,
  name: string,
  value: string | null,
): void {
  if (dom.localName !== "input" || name.toLowerCase() !== "type") return;
  if (inputKindOf(value) !== kind) {
    throw new TypeError(`The type of this ${kind} can't change: create another element`);
  }
}

const readValue = (dom: IDomValueElement): string => dom.value;

function writeValue(dom: IDomValueElement, value: string): void {
  assertString("The value", value);
  dom.value = value;
}

/** An element of any kind, on the DOM's. */
class WebPageElement<TDom extends IDomElement = IDomElement> extends ElementEventReceiver {
  readonly kind: ElementKind;
  readonly classList: IClassList;
  readonly dom: TDom;
  readonly #context: IElementContext;

  constructor(kind: ElementKind, dom: TDom, context: IElementContext) {
    super(dom, context);
    this.kind = kind;
    this.classList = createClassList(dom);
    this.dom = dom;
    this.#context = context;
    // Test runners print elements: these two would show the whole page.
    Object.defineProperty(this, "dom", { enumerable: false });
  }

  get textContent(): string {
    return this.dom.textContent as string;
  }

  set textContent(text: string) {
    assertString("The text", text);
    this.dom.textContent = text;
  }

  getAttribute(name: string): string | undefined {
    assertName("The name of an attribute", name);
    return this.dom.getAttribute(name) ?? undefined;
  }

  setAttribute(name: string, value: string): void {
    assertName("The name of an attribute", name);
    assertString("The value of an attribute", value);
    assertKeepsKind(this.kind, this.dom, name, value);
    this.dom.setAttribute(name, value);
  }

  removeAttribute(name: string): void {
    assertName("The name of an attribute", name);
    assertKeepsKind(this.kind, this.dom, name, null);
    this.dom.removeAttribute(name);
  }

  focus(): void {
    this.dom.focus();
  }

  blur(): void {
    this.dom.blur();
  }

  append(...children: readonly unknown[]): void {
    this.#context.append(this.dom, children);
  }

  remove(): void {
    this.#context.remove(this.dom);
  }

  closest<K extends ElementKind>(kind: K): WebPageElements[K] | undefined {
    return this.#context.closestTo(this.dom, kind);
  }

  getElements<K extends ElementKind>(
    kind: K,
    filter?: IElementFilter,
  ): readonly WebPageElements[K][];
  getElements<S extends string>(
    selector: ElementSelector<S>,
  ): readonly SelectableElements[SelectedKind<S>][];
  getElements(selector: string, filter?: IElementFilter): readonly AnyElement[] {
    return this.#context.elementsIn(this.dom, selector, filter);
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
  input: ValueElement,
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
