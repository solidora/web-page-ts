import { ancestryOf } from "./ancestry.ts";
import type { IDomDocument, IDomElement, IDomEvent } from "./dom.ts";
import { createElement, type IElementContext } from "./element.ts";
import { EventReceiver } from "./event-receiver.ts";
import { moveAttributes, releaseAttributes } from "./held-attributes.ts";
import { kindOf, tagNameOf } from "./kinds.ts";
import {
  assertKind,
  isSelected,
  readFilter,
  readIdSelector,
  readNewKind,
  readSelectors,
} from "./selector.ts";
import { type ISwapStage, PreparedSwap } from "./swap.ts";
import type {
  AnyElement,
  ElementKind,
  IElement,
  IElementCreator,
  IElementFilter,
  IElementGetter,
  IElementsGetter,
  IPreparedSwap,
  IWebPageProvider,
  WebPageElements,
} from "./types.ts";
import { assertFunction, assertName, assertObject, describe } from "./validation.ts";

/** What makes a page of a document. */
export interface IPageSettings {
  /** Whether `ControlOrMeta` is Command. */
  readonly isMac: boolean;
  /** Adds what only the elements of a mode have. */
  readonly complete?: (element: AnyElement, dom: IDomElement) => void;
  readonly stage: ISwapStage;
}

/** The DOM's element of each of ours, and its document. */
const origins = new WeakMap<
  object,
  { readonly dom: IDomElement; readonly document: IDomDocument }
>();

function readKindAndId(kind: unknown, by: unknown): ReturnType<typeof readIdSelector> {
  assertKind(kind);
  assertObject("What to find", by);
  const { id } = by as { readonly id?: unknown };
  assertName("The id", id);
  return [kind, undefined, id];
}

/** @throws {Error} If `dom` isn't of this kind. */
function assertHasKind(dom: IDomElement, kind: ElementKind, id: string): void {
  const found = kindOf(dom);
  if (found === kind) return;
  const actual =
    found === undefined
      ? `is a <${dom.localName}>, which has no kind`
      : `is of the kind ${describe(found)}, not ${describe(kind)}`;
  throw new Error(`The element ${describe(id)} ${actual}`);
}

/** @throws {Error} If `dom` isn't of this type, when there is one. */
function assertHasType(dom: IDomElement, type: string | undefined, id: string): void {
  const actual = dom.getAttribute("type") ?? undefined;
  if (type === undefined || actual === type) return;
  throw new Error(
    `The element ${describe(id)} is an input of the type ${describe(actual)}, not ${describe(type)}`,
  );
}

const isElement = (node: unknown): node is IDomElement =>
  typeof (node as Partial<IDomElement> | null)?.localName === "string";

function assertIsNotIn(child: IDomElement, parent: IDomElement): void {
  for (const dom of ancestryOf(parent)) {
    if (dom === child) throw new TypeError("An element can't contain itself");
  }
}

/** Our elements for those of a document: the same one each time. */
class Elements implements IElementContext {
  readonly isMac: boolean;
  readonly #document: IDomDocument;
  readonly #complete: IPageSettings["complete"];
  readonly #stage: ISwapStage;
  readonly #known = new WeakMap<IDomElement, AnyElement>();

  constructor(document: IDomDocument, { isMac, complete, stage }: IPageSettings) {
    this.#document = document;
    this.#stage = stage;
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
      for (const dom of ancestryOf(event.target)) {
        const kind = kindOf(dom);
        if (kind !== undefined) return this.of(kind, dom);
      }
    }
    return this.body();
  };

  readonly elementsIn = (
    root: Pick<IDomElement, "getElementsByTagName">,
    selector: string,
    filter: IElementFilter | undefined,
  ): readonly AnyElement[] => {
    const selectors =
      filter === undefined ? readSelectors(selector) : [readFilter(selector, filter)];
    const [name, ...others] = new Set(
      selectors.map((parts) => tagNameOf(parts[parts.length - 1].kind)),
    );
    const isWanted = this.#isWantedIn(root);
    // One list for all the selectors, so that the elements are in page order, and only there once.
    return Array.from(root.getElementsByTagName(others.length === 0 ? name : "*"))
      .filter((dom) => selectors.some((parts) => isSelected(dom, parts)) && isWanted(dom))
      .map((dom) => this.of(kindOf(dom) as ElementKind, dom));
  };

  /** What the code of `root` can find: a version that waits only finds its own elements. */
  #isWantedIn(root: unknown): (dom: IDomElement) => boolean {
    const { isConcealed } = this.#stage;
    if (isElement(root) && isConcealed(root)) return () => true;
    return (dom) => !isConcealed(dom);
  }

  readonly closestTo = <K extends ElementKind>(
    from: IDomElement,
    kind: K,
  ): WebPageElements[K] | undefined => {
    assertKind(kind);
    for (const dom of ancestryOf(from)) if (kindOf(dom) === kind) return this.of(kind, dom);
    return undefined;
  };

  readonly append = (parent: IDomElement, children: readonly unknown[]): void => {
    // Every child is checked before the first one moves.
    for (const dom of children.map((child) => this.#readChild(parent, child))) {
      this.#stage.settle(dom);
      moveAttributes(dom, parent);
      parent.append(dom);
    }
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
    this.#stage.settle(dom);
    dom.remove();
    releaseAttributes(dom);
  };

  readonly finishSwap = (dom: IDomElement): void => this.#stage.finish(dom);

  readonly prepareSwap = async (
    dom: IDomElement,
    kind: ElementKind,
    prepare: (next: never) => unknown,
  ): Promise<IPreparedSwap<AnyElement>> => {
    this.#assertIsNotBody(dom);
    assertFunction("What prepares the new version", prepare);
    // The copy must have none of the styles of a swap that has just been done.
    this.#stage.finish(dom);
    const nextDom = dom.cloneNode();
    const next = this.of(kind, nextDom);
    await prepare(next as never);
    if (!dom.isConnected || this.#stage.isConcealed(dom)) {
      throw new Error("The element to replace is not on the page");
    }
    return new PreparedSwap(dom, next, await this.#stage.stage(dom, nextDom));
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

  readonly getElement = ((selector: string, by?: unknown): AnyElement => {
    const [kind, type, id] =
      by === undefined ? readIdSelector(selector) : readKindAndId(selector, by);
    const dom = this.#document.getElementById(id);
    if (dom === null) throw new Error(`The page has no ${kind} with the id ${describe(id)}`);
    assertHasKind(dom, kind, id);
    assertHasType(dom, type, id);
    return this.#elements.of(kind, dom);
  }) as IElementGetter["getElement"];

  readonly getElements = ((selector: string, filter?: IElementFilter): readonly AnyElement[] =>
    this.#elements.elementsIn(this.#document, selector, filter)) as IElementsGetter["getElements"];

  readonly createElement = ((newKind: unknown): AnyElement => {
    const [kind, type] = readNewKind(newKind);
    if (kind === "body") throw new TypeError("A page has only one body");
    const dom = this.#document.createElement(tagNameOf(kind));
    if (type !== undefined) dom.setAttribute("type", type);
    return this.#elements.of(kind, dom);
  }) as IElementCreator["createElement"];
}
