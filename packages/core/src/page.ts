import type { IAddonHost } from "./addon.ts";
import { ancestryOf, isElement } from "./ancestry.ts";
import type { IDomDocument, IDomElement } from "./dom.ts";
import { createElement, type IElementContext } from "./element.ts";
import { defineListening, listen, noteOpen } from "./events.ts";
import { releaseAttributes } from "./held-attributes.ts";
import { kindOf, tagNameOf } from "./kinds.ts";
import type { NewContent } from "./new-elements.ts";
import { Placing } from "./placing.ts";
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
  IElementFilter,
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
  readonly complete?: (element: AnyElement) => void;
  readonly stage: ISwapStage;
  /** What the body contains at first, instead of what is there. */
  readonly initialBody: NewContent | undefined;
}

function readKindAndId(kind: unknown, by: unknown): ReturnType<typeof readIdSelector> {
  const [read, type] = readNewKind(kind);
  assertObject("What to find", by);
  const { id } = by as { readonly id?: unknown };
  assertName("The id", id);
  // For a checkbox and a radio button, the kind says it all.
  return [read, tagNameOf(read) === read ? type : undefined, id];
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

/** @throws {Error} If `dom` is an input of numbers. */
function assertIsNotNumber(dom: IDomElement, actual: string | undefined, id: string): void {
  if (dom.localName !== "input" || actual !== "number") return;
  throw new Error(
    `The element ${describe(id)} is an input of the type "number": say it, with input[type='number']`,
  );
}

/** @throws {Error} If `dom` isn't of this type. The type "number" has to be said, as others don't. */
function assertHasType(dom: IDomElement, type: string | undefined, id: string): void {
  const actual = dom.getAttribute("type")?.toLowerCase();
  if (type === undefined) return assertIsNotNumber(dom, actual, id);
  if (actual === type) return;
  throw new Error(
    `The element ${describe(id)} is an input of the type ${describe(actual)}, not ${describe(type)}`,
  );
}

/** @throws {Error} If the browser hasn't read it yet. */
function bodyOf({ body }: IDomDocument): IDomElement {
  if (body !== null) return body;
  throw new Error("The page has no body yet: load this code as a module, or after the body");
}

/** Our elements for those of a document: the same one each time. */
class Elements implements IElementContext {
  readonly isMac: boolean;
  readonly document: IDomDocument;
  readonly #complete: IPageSettings["complete"];
  readonly #stage: ISwapStage;
  readonly placing: Placing;
  readonly #known = new WeakMap<IDomElement, AnyElement>();

  constructor(document: IDomDocument, { isMac, complete, stage }: IPageSettings) {
    this.document = document;
    this.#stage = stage;
    this.isMac = isMac;
    this.#complete = complete;
    this.placing = new Placing({
      document,
      stage,
      of: (dom) => this.of(kindOf(dom) as ElementKind, dom),
      childrenIn: (parent) => this.childrenIn(parent),
    });
  }

  of<K extends ElementKind>(kind: K, dom: IDomElement): WebPageElements[K] {
    let element = this.#known.get(dom);
    // Other code than ours may have changed the type of an input since.
    if (element?.kind !== kind) {
      element = createElement(kind, dom, this);
      this.#complete?.(element);
      this.#known.set(dom, element);
    }
    return element as WebPageElements[K];
  }

  body(): IElement<"body"> {
    return this.of("body", bodyOf(this.document));
  }

  /** Replaces all that the body contains. */
  fillBody(content: NewContent): void {
    this.placing.fill(bodyOf(this.document), content);
  }

  readonly nearestTo = (node: unknown): AnyElement => {
    if (isElement(node)) {
      for (const dom of ancestryOf(node)) {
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

  /** What `parent` directly contains, but for a version that waits. */
  readonly childrenIn = (parent: IDomElement): readonly IDomElement[] =>
    Array.from(parent.children).filter(this.#isWantedIn(parent));

  /** Our elements among what `parent` directly contains. */
  readonly elementsOf = (parent: IDomElement): readonly AnyElement[] =>
    this.childrenIn(parent).flatMap((dom) => {
      const kind = kindOf(dom);
      return kind === undefined ? [] : this.of(kind, dom);
    });

  readonly matches = (dom: IDomElement, selector: string): boolean =>
    readSelectors(selector).some((parts) => isSelected(dom, parts));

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

  readonly remove = (dom: IDomElement): void => {
    this.placing.assertIsNotBody(dom);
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
    this.placing.assertIsNotBody(dom);
    assertFunction("What prepares the new version", prepare);
    // The copy must have none of the styles of a swap that has just been done.
    this.#stage.finish(dom);
    const nextDom = dom.cloneNode();
    noteOpen(nextDom);
    const next = this.of(kind, nextDom);
    await prepare(next as never);
    if (!dom.isConnected || this.#stage.isConcealed(dom)) {
      throw new Error("The element to replace is not on the page");
    }
    return new PreparedSwap(dom, next, await this.#stage.stage(dom, nextDom));
  };
}

/** A page, and what its addons need of it besides their mode. */
type ICreatedPage = Omit<IAddonHost, "mode">;

/** The page of a document. */
class WebPage {
  readonly #document: IDomDocument;
  readonly #elements: Elements;

  constructor(document: IDomDocument, settings: IPageSettings) {
    this.#document = document;
    this.#elements = new Elements(document, settings);
    if (settings.initialBody !== undefined) this.#elements.fillBody(settings.initialBody);
  }

  get body(): AnyElement {
    return this.#elements.body();
  }

  readonly get = (selector: string, by?: unknown): AnyElement => {
    const [kind, type, id] =
      by === undefined ? readIdSelector(selector) : readKindAndId(selector, by);
    const dom = this.#document.getElementById(id);
    if (dom === null) throw new Error(`The page has no ${kind} with the id ${describe(id)}`);
    assertHasKind(dom, kind, id);
    assertHasType(dom, type, id);
    return this.#elements.of(kind, dom);
  };

  readonly getAll = (selector: string, filter?: IElementFilter): readonly AnyElement[] =>
    this.#elements.elementsIn(this.#document, selector, filter);

  readonly create = (...args: readonly unknown[]): AnyElement =>
    this.#elements.placing.create(args);

  static {
    defineListening(this.prototype, (page, method, args) =>
      listen(page.#document, page.#elements, method, args),
    );
  }
}

/** The page of a document, whose elements the types say, and what its addons need of it. */
export function createPage(document: IDomDocument, settings: IPageSettings): ICreatedPage {
  const page = new WebPage(document, settings);
  return {
    page: page as unknown as IWebPageProvider,
    document,
    isWaiting: settings.stage.isConcealed,
  };
}
