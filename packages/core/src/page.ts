import type { IDomDocument, IDomElement, IDomEvent } from "./dom.ts";
import { createElement, type IElementContext } from "./element.ts";
import { EventReceiver } from "./event-receiver.ts";
import { isKind, kindOf, tagNameOf } from "./kinds.ts";
import type {
  AnyElement,
  CreatableElementKind,
  ElementKind,
  IElement,
  IElementId,
  IWebPageProvider,
  WebPageElements,
} from "./types.ts";
import { assertName, assertObject, describe } from "./validation.ts";

/** What makes a page of a document. */
export interface IPageSettings {
  /** Whether `ControlOrMeta` is Command. */
  readonly isMac: boolean;
  /** Adds what only the elements of a mode have. */
  readonly complete?: (element: AnyElement, dom: IDomElement) => void;
}

/** The DOM's element of each of ours, and its document. */
const origins = new WeakMap<
  object,
  { readonly dom: IDomElement; readonly document: IDomDocument }
>();

function assertKind(kind: unknown): asserts kind is ElementKind {
  if (!isKind(kind)) throw new TypeError(`There is no kind of element ${describe(kind)}`);
}

function readId(by: unknown): string {
  assertObject("What to find", by);
  const { id } = by as { readonly id?: unknown };
  assertName("The id", id);
  return id;
}

const isElement = (node: unknown): node is IDomElement =>
  typeof (node as Partial<IDomElement> | null)?.localName === "string";

/** `from` and its parents, up to the page. */
function* ancestry(from: IDomElement): Generator<IDomElement, void, undefined> {
  for (let dom: IDomElement | null = from; dom !== null; dom = dom.parentElement) yield dom;
}

function assertIsNotIn(child: IDomElement, parent: IDomElement): void {
  for (const dom of ancestry(parent)) {
    if (dom === child) throw new TypeError("An element can't contain itself");
  }
}

/** Our elements for those of a document: the same one each time. */
class Elements implements IElementContext {
  readonly isMac: boolean;
  readonly #document: IDomDocument;
  readonly #complete: IPageSettings["complete"];
  readonly #known = new WeakMap<IDomElement, AnyElement>();

  constructor(document: IDomDocument, { isMac, complete }: IPageSettings) {
    this.#document = document;
    this.isMac = isMac;
    this.#complete = complete;
  }

  of<K extends ElementKind>(kind: K, dom: IDomElement): WebPageElements[K] {
    let element = this.#known.get(dom);
    // Other code than ours may have changed the type of an input since.
    if (element?.kind !== kind) {
      element = createElement(kind, dom, this);
      this.#complete?.(element, dom);
      this.#known.set(dom, element);
      origins.set(element, { dom, document: this.#document });
    }
    return element as WebPageElements[K];
  }

  body(): IElement<"body"> {
    const { body } = this.#document;
    if (body === null) {
      throw new Error("The page has no body yet: load this code as a module, or after the body");
    }
    return this.of("body", body);
  }

  readonly targetOf = (event: IDomEvent): AnyElement => {
    if (isElement(event.target)) {
      for (const dom of ancestry(event.target)) {
        const kind = kindOf(dom);
        if (kind !== undefined) return this.of(kind, dom);
      }
    }
    return this.body();
  };

  readonly elementsIn = <K extends ElementKind>(
    root: Pick<IDomElement, "getElementsByTagName">,
    kind: K,
  ): readonly WebPageElements[K][] => {
    assertKind(kind);
    return Array.from(root.getElementsByTagName(tagNameOf(kind)))
      .filter((dom) => kindOf(dom) === kind)
      .map((dom) => this.of(kind, dom));
  };

  readonly closestTo = <K extends ElementKind>(
    from: IDomElement,
    kind: K,
  ): WebPageElements[K] | undefined => {
    assertKind(kind);
    for (const dom of ancestry(from)) if (kindOf(dom) === kind) return this.of(kind, dom);
    return undefined;
  };

  readonly append = (parent: IDomElement, children: readonly unknown[]): void => {
    // Every child is checked before the first one moves.
    for (const dom of children.map((child) => this.#readChild(parent, child))) parent.append(dom);
  };

  #readChild(parent: IDomElement, child: unknown): IDomElement {
    const origin = origins.get(child as object);
    if (origin?.document !== this.#document) {
      throw new TypeError(
        "append() takes elements of this page, from createElement() for new ones",
      );
    }
    this.#assertIsNotBody(origin.dom);
    assertIsNotIn(origin.dom, parent);
    return origin.dom;
  }

  readonly remove = (dom: IDomElement): void => {
    this.#assertIsNotBody(dom);
    dom.remove();
  };

  #assertIsNotBody(dom: IDomElement): void {
    if (dom === this.#document.body) throw new TypeError("The body can't be moved or removed");
  }
}

/** The page of a document. */
export class WebPage extends EventReceiver implements IWebPageProvider {
  readonly #document: IDomDocument;
  readonly #elements: Elements;

  constructor(document: IDomDocument, settings: IPageSettings) {
    const elements = new Elements(document, settings);
    super(document, elements);
    this.#document = document;
    this.#elements = elements;
  }

  get body(): IElement<"body"> {
    return this.#elements.body();
  }

  readonly findElement = <K extends ElementKind>(
    kind: K,
    by: IElementId,
  ): WebPageElements[K] | undefined => {
    assertKind(kind);
    const id = readId(by);
    const dom = this.#document.getElementById(id);
    if (dom === null) return undefined;
    const found = kindOf(dom);
    if (found !== kind) {
      const actual =
        found === undefined
          ? `is a <${dom.localName}>, which has no kind`
          : `is of the kind ${describe(found)}, not ${describe(kind)}`;
      throw new Error(`The element ${describe(id)} ${actual}`);
    }
    return this.#elements.of(kind, dom);
  };

  readonly getElement = <K extends ElementKind>(kind: K, by: IElementId): WebPageElements[K] => {
    const element = this.findElement(kind, by);
    if (element === undefined) {
      throw new Error(`The page has no ${kind} with the id ${describe(by.id)}`);
    }
    return element;
  };

  getElements<K extends ElementKind>(kind: K): readonly WebPageElements[K][] {
    return this.#elements.elementsIn(this.#document, kind);
  }

  readonly createElement = <K extends CreatableElementKind>(kind: K): WebPageElements[K] => {
    assertKind(kind);
    if ((kind as ElementKind) === "body") throw new TypeError("A page has only one body");
    const name = tagNameOf(kind);
    const dom = this.#document.createElement(name);
    if (name !== kind) dom.setAttribute("type", kind);
    return this.#elements.of(kind, dom);
  };
}
