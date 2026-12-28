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

// An attribute as a property: an empty text, or `false`, when the element doesn't have it.

const readText = (dom: IDomElement, name: string): string => dom.getAttribute(name) ?? "";

function writeText(dom: IDomElement, name: string, text: string): void {
  assertString(`The ${name}`, text);
  dom.setAttribute(name, text);
}

const readFlag = (dom: IDomElement, name: string): boolean => dom.getAttribute(name) !== null;

function writeFlag(dom: IDomElement, name: string, isSet: boolean): void {
  if (isSet) dom.setAttribute(name, "");
  else dom.removeAttribute(name);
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
  protected readonly dom: TDom;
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

  get id(): string {
    return readText(this.dom, "id");
  }

  set id(id: string) {
    writeText(this.dom, "id", id);
  }

  get title(): string {
    return readText(this.dom, "title");
  }

  set title(title: string) {
    writeText(this.dom, "title", title);
  }

  get hidden(): boolean {
    return readFlag(this.dom, "hidden");
  }

  set hidden(hidden: boolean) {
    writeFlag(this.dom, "hidden", hidden);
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
  ): readonly WebPageElements[SelectedKind<S>][];
  getElements(selector: string, filter?: IElementFilter): readonly AnyElement[] {
    return this.#context.elementsIn(this.dom, selector, filter);
  }
}

class LinkElement extends WebPageElement {
  get href(): string {
    return readText(this.dom, "href");
  }

  set href(href: string) {
    writeText(this.dom, "href", href);
  }

  get target(): string {
    return readText(this.dom, "target");
  }

  set target(target: string) {
    writeText(this.dom, "target", target);
  }

  get rel(): string {
    return readText(this.dom, "rel");
  }

  set rel(rel: string) {
    writeText(this.dom, "rel", rel);
  }

  get download(): string {
    return readText(this.dom, "download");
  }

  set download(download: string) {
    writeText(this.dom, "download", download);
  }
}

class ImageElement extends WebPageElement {
  get src(): string {
    return readText(this.dom, "src");
  }

  set src(src: string) {
    writeText(this.dom, "src", src);
  }

  get alt(): string {
    return readText(this.dom, "alt");
  }

  set alt(alt: string) {
    writeText(this.dom, "alt", alt);
  }
}

class LabelElement extends WebPageElement {
  get htmlFor(): string {
    return readText(this.dom, "for");
  }

  set htmlFor(htmlFor: string) {
    writeText(this.dom, "for", htmlFor);
  }
}

class ButtonElement<TDom extends IDomElement = IDomElement> extends WebPageElement<TDom> {
  get disabled(): boolean {
    return readFlag(this.dom, "disabled");
  }

  set disabled(disabled: boolean) {
    writeFlag(this.dom, "disabled", disabled);
  }
}

class OptionElement extends ButtonElement<IDomValueElement> {
  get value(): string {
    return readValue(this.dom);
  }

  set value(value: string) {
    writeValue(this.dom, value);
  }
}

/** What every field of a form has. */
class FieldElement<TDom extends IDomElement> extends ButtonElement<TDom> {
  get name(): string {
    return readText(this.dom, "name");
  }

  set name(name: string) {
    writeText(this.dom, "name", name);
  }

  get required(): boolean {
    return readFlag(this.dom, "required");
  }

  set required(required: boolean) {
    writeFlag(this.dom, "required", required);
  }
}

class SelectElement extends FieldElement<IDomValueElement> {
  get value(): string {
    return readValue(this.dom);
  }

  set value(value: string) {
    writeValue(this.dom, value);
  }
}

/** A field to type in. */
class TextFieldElement extends SelectElement {
  get placeholder(): string {
    return readText(this.dom, "placeholder");
  }

  set placeholder(placeholder: string) {
    writeText(this.dom, "placeholder", placeholder);
  }

  get readOnly(): boolean {
    return readFlag(this.dom, "readonly");
  }

  set readOnly(readOnly: boolean) {
    writeFlag(this.dom, "readonly", readOnly);
  }
}

class CheckboxElement extends FieldElement<IDomCheckableElement> {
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

/** The classes of the kinds that have more than the others. */
const CLASSES: Readonly<Partial<Record<ElementKind, ElementClass>>> = {
  a: LinkElement,
  button: ButtonElement,
  checkbox: CheckboxElement,
  img: ImageElement,
  input: TextFieldElement,
  label: LabelElement,
  option: OptionElement,
  radio: RadioElement,
  select: SelectElement,
  textarea: TextFieldElement,
};

/** Our element for `dom`, which is of this kind. */
export function createElement(
  kind: ElementKind,
  dom: IDomElement,
  context: IElementContext,
): AnyElement {
  const Class = CLASSES[kind] ?? WebPageElement;
  return new Class(kind, dom as never, context) as unknown as AnyElement;
}
