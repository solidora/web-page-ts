import type { IDomElement } from "@solidora/web-page";
import { ClassList } from "./class-list.ts";
import type { CompatListener, CompatOptions, Listeners } from "./events.ts";
import { Finder, inside } from "./finder.ts";
import { missing, withGaps } from "./gap.ts";
import { collectionOf } from "./lists.ts";
import { datasetOf, styleOf } from "./named-texts.ts";
import { defineReflected } from "./reflected.ts";
import { readSelector } from "./selector.ts";

/** What an element needs of the document that it belongs to. */
export interface ICompatContext {
  readonly document: Document;
  /** The element of the code for the one in memory: the same one each time. */
  readonly of: (dom: IDomElement) => Element;
  /** @throws {TypeError} If `element` isn't an element of this document. */
  readonly domOf: (element: unknown) => IDomElement;
  readonly listenersOf: (dom: IDomElement) => Listeners;
}

const notFound = (what: string): DOMException =>
  new DOMException(`${what} is not a child of this element`, "NotFoundError");

type Content = Element | string;

/** An element with the DOM's names, on one of the page in memory. */
class CompatElement extends Finder {
  readonly #dom: IDomElement;
  readonly #context: ICompatContext;
  // Made when they are needed, and then always the same ones.
  #classList: object | undefined;
  #style: object | undefined;
  readonly dataset: object;
  readonly nodeType = 1;

  constructor(dom: IDomElement, context: ICompatContext) {
    super(dom, context.of, dom);
    this.#dom = dom;
    this.#context = context;
    this.dataset = datasetOf(dom);
    defineReflected(this, dom);
  }

  // ---------------------------------------------------------------- names

  get localName(): string {
    return this.#dom.localName;
  }

  get tagName(): string {
    return this.localName.toUpperCase();
  }

  get nodeName(): string {
    return this.tagName;
  }

  get namespaceURI(): string | null {
    return this.#dom.namespaceURI;
  }

  // ---------------------------------------------------------------- attributes

  getAttribute(name: string): string | null {
    return this.#dom.getAttribute(name);
  }

  setAttribute(name: string, value: string): void {
    this.#dom.setAttribute(name, String(value));
  }

  removeAttribute(name: string): void {
    this.#dom.removeAttribute(name);
  }

  hasAttribute(name: string): boolean {
    return this.getAttribute(name) !== null;
  }

  toggleAttribute(name: string, isWanted: boolean = !this.hasAttribute(name)): boolean {
    if (!isWanted) this.removeAttribute(name);
    else if (!this.hasAttribute(name)) this.setAttribute(name, "");
    return isWanted;
  }

  getAttributeNames(): string[] {
    return Array.from(this.#dom.getAttributeNames());
  }

  get classList(): object {
    return (this.#classList ??= ClassList.of(this.#dom));
  }

  set classList(value: string) {
    this.setAttribute("class", value);
  }

  get style(): object {
    return (this.#style ??= styleOf(this.#dom.style));
  }

  set style(value: string) {
    this.#dom.style.cssText = value;
  }

  // ---------------------------------------------------------------- around

  #ofAll(doms: readonly IDomElement[]): readonly Element[] {
    return doms.map(this.#context.of);
  }

  #orNull(dom: IDomElement | undefined | null): Element | null {
    return dom ? this.#context.of(dom) : null;
  }

  get ownerDocument(): Document {
    return this.#context.document;
  }

  get isConnected(): boolean {
    return this.#dom.isConnected;
  }

  get parentElement(): Element | null {
    if (this.localName === "body") throw missing("What contains the <body>, the <html> element,");
    return this.#orNull(this.#dom.parentElement);
  }

  get parentNode(): Element | null {
    return this.parentElement;
  }

  get children(): object {
    return collectionOf(() => this.#ofAll(Array.from(this.#dom.children)));
  }

  get childElementCount(): number {
    return this.#dom.children.length;
  }

  get firstElementChild(): Element | null {
    return this.#orNull(this.#dom.children[0]);
  }

  get lastElementChild(): Element | null {
    return this.#orNull(Array.from(this.#dom.children).at(-1));
  }

  #siblingAt(distance: -1 | 1): Element | null {
    const siblings = Array.from(this.#dom.parentElement?.children ?? []);
    return this.#orNull(siblings[siblings.indexOf(this.#dom) + distance]);
  }

  get nextElementSibling(): Element | null {
    return this.#siblingAt(1);
  }

  get previousElementSibling(): Element | null {
    return this.#siblingAt(-1);
  }

  get #ancestry(): readonly IDomElement[] {
    const all: IDomElement[] = [];
    for (let one: IDomElement | null = this.#dom; one !== null; one = one.parentElement) {
      all.push(one);
    }
    return all;
  }

  contains(other: Element | null): boolean {
    if (other === null) return false;
    const dom = this.#context.domOf(other);
    return dom === this.#dom || inside(this.#dom).includes(dom);
  }

  matches(selector: string): boolean {
    return readSelector(selector)(this.#dom, this.#dom);
  }

  closest(selector: string): Element | null {
    const isWanted = readSelector(selector);
    return this.#orNull(this.#ancestry.find((dom) => isWanted(dom, this.#dom)));
  }

  // ---------------------------------------------------------------- content

  get textContent(): string {
    return this.#dom.textContent!;
  }

  set textContent(text: string | null) {
    const content = text ?? "";
    this.#dom.replaceChildren(...(content === "" ? [] : [String(content)]));
  }

  /**
   * What core takes for `content`, given for `parent`.
   * @throws {DOMException} If one of them contains `parent`, or is it.
   */
  #read(content: readonly Content[], parent: IDomElement | null): (IDomElement | string)[] {
    const read = content.map((one) => (typeof one === "string" ? one : this.#context.domOf(one)));
    const isLoop = (one: IDomElement | string): boolean =>
      typeof one !== "string" && (one === parent || inside(one).includes(parent!));
    if (read.some(isLoop)) {
      throw new DOMException("An element can't be put in itself", "HierarchyRequestError");
    }
    return read;
  }

  append(...content: readonly Content[]): void {
    this.#dom.append(...this.#read(content, this.#dom));
  }

  prepend(...content: readonly Content[]): void {
    this.#dom.prepend(...this.#read(content, this.#dom));
  }

  replaceChildren(...content: readonly Content[]): void {
    this.#dom.replaceChildren(...this.#read(content, this.#dom));
  }

  before(...content: readonly Content[]): void {
    this.#addBeside("before", content);
  }

  after(...content: readonly Content[]): void {
    this.#addBeside("after", content);
  }

  replaceWith(...content: readonly Content[]): void {
    this.#addBeside("after", content);
    if (!content.includes(this.#context.of(this.#dom))) this.remove();
  }

  /** As in the DOM, nothing happens without a parent. */
  #addBeside(place: "after" | "before", content: readonly Content[]): void {
    const { parentElement } = this.#dom;
    if (parentElement !== null) this.#dom[place](...this.#read(content, parentElement));
  }

  remove(): void {
    this.#dom.remove();
  }

  appendChild(child: Element): Element {
    this.append(child);
    return child;
  }

  /** @throws {DOMException} If `child` isn't directly inside. */
  #childOf(child: Element): IDomElement {
    const dom = this.#context.domOf(child);
    if (dom.parentElement !== this.#dom) throw notFound(`<${dom.localName}>`);
    return dom;
  }

  insertBefore(child: Element, next: Element | null): Element {
    if (next === null) return this.appendChild(child);
    const place = this.#childOf(next);
    if (child !== next) place.before(...this.#read([child], this.#dom));
    return child;
  }

  removeChild(child: Element): Element {
    this.#childOf(child).remove();
    return child;
  }

  replaceChild(next: Element, child: Element): Element {
    const place = this.#childOf(child);
    const [dom] = this.#read([next], this.#dom);
    if (next !== child) place.replaceWith(dom as IDomElement);
    return child;
  }

  cloneNode(isDeep = false): Element {
    if (isDeep) throw missing("cloneNode(true)");
    return this.#context.of(this.#dom.cloneNode());
  }

  // ---------------------------------------------------------------- events

  focus(): void {
    this.#dom.focus();
  }

  blur(): void {
    this.#dom.blur();
  }

  addEventListener(type: string, listener: CompatListener, options?: CompatOptions): void {
    this.#context.listenersOf(this.#dom).add(type, listener, options);
  }

  removeEventListener(
    type: string,
    listener: CompatListener,
    options?: EventListenerOptions | boolean,
  ): void {
    this.#context.listenersOf(this.#dom).remove(type, listener, options);
  }
}

/** The element of the code for `dom`: what it doesn't have throws. */
export const createCompatElement = (dom: IDomElement, context: ICompatContext): Element =>
  withGaps(new CompatElement(dom, context), `<${dom.localName}>`) as unknown as Element;
