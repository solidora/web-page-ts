import type { DomContent, IDomDocument, IDomElement } from "./dom.ts";
import { originOf } from "./element.ts";
import { moveAttributes, releaseAttributes } from "./held-attributes.ts";
import { kindOf } from "./kinds.ts";
import {
  assertHasContent,
  createContent,
  createOne,
  type IElementFactory,
  type NewContent,
  readByKind,
  readDeclaration,
  readList,
  readNewContent,
} from "./new-elements.ts";
import type { ISwapStage } from "./swap.ts";
import type { AnyElement } from "./types.ts";
import { assertString, describe } from "./validation.ts";

/** What the content of elements needs from the page. */
export interface IPlacingContext {
  readonly document: IDomDocument;
  readonly stage: ISwapStage;
  /** Our element for `dom`, which is of one of our kinds. */
  readonly of: (dom: IDomElement) => AnyElement;
  /** What `parent` directly contains, but for what is there to be shown later. */
  readonly childrenIn: (parent: IDomElement) => readonly IDomElement[];
}

/** The elements that exist and only move, wherever they are in a new content. */
const movedIn = (content: NewContent): readonly IDomElement[] =>
  content.flatMap((item) => {
    if (typeof item === "string") return [];
    return "moved" in item ? item.moved : movedIn(item.content);
  });

/** @throws {RangeError | TypeError} If `index` isn't one from 0 to `count`. */
function assertIndex(index: unknown, count: number): asserts index is number {
  if (typeof index !== "number") {
    throw new TypeError(
      `The place must be a name such as "start" or "end", or an index, not ${describe(index)}`,
    );
  }
  if (!Number.isInteger(index) || index < 0 || index > count) {
    throw new RangeError(`The index must be a whole number from 0 to ${count}, not ${index}`);
  }
}

/** What puts a content before `following`, or at the end of `parent` without it. */
const putBefore =
  (following: IDomElement | undefined, parent: IDomElement) =>
  (all: readonly DomContent[]): void => {
    if (following === undefined) parent.append(...all);
    else following.before(...all);
  };

/** Puts what is created or moved at its place on the page. */
export class Placing {
  readonly #context: IPlacingContext;
  readonly #factory: IElementFactory;
  /** For what isn't on the page yet. */
  readonly #newRules = this.#rulesFor(undefined);

  constructor(context: IPlacingContext) {
    this.#context = context;
    this.#factory = {
      document: context.document,
      take: (dom, parent) => this.#take(dom, parent),
      listen: (dom, { method, args }) => {
        const element = context.of(dom) as unknown as Record<
          typeof method,
          (...all: readonly unknown[]) => unknown
        >;
        element[method](...args);
      },
    };
  }

  /** Creates an element that isn't on the page yet, from what `create()` takes. */
  create(args: readonly unknown[]): AnyElement {
    const [first] = args;
    const isDeclared = typeof first === "object" && first !== null;
    const element = isDeclared
      ? readDeclaration(first, this.#newRules)
      : readByKind(args, this.#newRules);
    return this.#context.of(createOne(this.#factory, element));
  }

  /** Adds in `parent` what `args` says. Gives the new element, unless it was a list. */
  addAt(parent: IDomElement, place: unknown, args: readonly unknown[]): AnyElement | undefined {
    return this.#place(parent, args, (content) => this.#findPlace(parent, place, content));
  }

  /** Adds beside `dom` what `args` says. Gives the new element, unless it was a list. */
  addSiblingAt(dom: IDomElement, place: unknown, args: readonly unknown[]): AnyElement | undefined {
    if (dom === this.#context.document.body) throw new TypeError("The body can't have siblings");
    const parent = dom.parentElement;
    if (parent === null) {
      throw new Error(`This ${kindOf(dom)} is in no other element: it can't have siblings`);
    }
    return this.#place(parent, args, (content) => {
      const isBeside = place === "previous" || place === "next";
      if (!isBeside) return this.#findPlace(parent, place, content);
      // It moves too, e.g. to be in a new element that takes its place.
      if (movedIn(content).includes(dom)) return this.#findPlaceOf(parent, dom, content);
      return (all) => dom[place === "previous" ? "before" : "after"](...all);
    });
  }

  addText(parent: IDomElement, text: unknown): void {
    assertString("The text", text);
    assertHasContent(kindOf(parent));
    parent.append(text);
  }

  /** Replaces all that `parent` contains by a list. */
  replace(parent: IDomElement, list: unknown): void {
    const content = readList(list, this.#rulesFor(parent));
    assertHasContent(kindOf(parent));
    this.fill(parent, content);
  }

  /** Replaces all that `parent` contains by a content that was read. */
  fill(parent: IDomElement, content: NewContent): void {
    const removed = this.#context.childrenIn(parent);
    const all = this.#create(parent, content);
    removed.forEach(this.#context.stage.settle);
    parent.replaceChildren(...all);
    for (const dom of removed) if (dom.parentElement === null) releaseAttributes(dom);
  }

  /** @throws {TypeError} If `dom` is the body. */
  assertIsNotBody(dom: IDomElement): void {
    if (dom === this.#context.document.body) {
      throw new TypeError("The body can't be moved or removed");
    }
  }

  #place(
    parent: IDomElement,
    args: readonly unknown[],
    findPlace: (content: NewContent) => (all: readonly DomContent[]) => void,
  ): AnyElement | undefined {
    // Everything is checked before anything moves.
    const { content, isList } = readNewContent(args, this.#rulesFor(parent));
    assertHasContent(kindOf(parent));
    const put = findPlace(content);
    const all = this.#create(parent, content);
    put(all);
    return isList ? undefined : this.#context.of(all[0] as IDomElement);
  }

  /** What puts `content` at `place` in `parent`. */
  #findPlace(
    parent: IDomElement,
    place: unknown,
    content: NewContent,
  ): (all: readonly DomContent[]) => void {
    if (place === "start") return (all) => parent.prepend(...all);
    if (place === "end") return (all) => parent.append(...all);
    // The index is the one that the first added element then has.
    const others = this.#staysIn(parent, content);
    assertIndex(place, others.length);
    return putBefore(others[place], parent);
  }

  /** What puts `content` where `dom`, a part of it, is in `parent`. */
  #findPlaceOf(
    parent: IDomElement,
    dom: IDomElement,
    content: NewContent,
  ): (all: readonly DomContent[]) => void {
    const children = this.#context.childrenIn(parent);
    const others = new Set(this.#staysIn(parent, content));
    const index = children.slice(0, children.indexOf(dom)).filter((one) => others.has(one)).length;
    return this.#findPlace(parent, index, content);
  }

  /** What `parent` directly contains, but for what `content` moves. */
  #staysIn(parent: IDomElement, content: NewContent): readonly IDomElement[] {
    const moved = new Set(movedIn(content));
    return this.#context.childrenIn(parent).filter((dom) => !moved.has(dom));
  }

  /** Creates what is new in `content`, ready to be put in `parent`. */
  #create(parent: IDomElement, content: NewContent): readonly DomContent[] {
    const all = createContent(this.#factory, parent, content);
    content.forEach((item, index) => {
      // What only moves was taken with its attributes.
      if (typeof item === "string" || "moved" in item) return;
      moveAttributes(all[index] as IDomElement, parent);
    });
    return all;
  }

  #take(dom: IDomElement, parent: IDomElement): void {
    this.#context.stage.settle(dom);
    moveAttributes(dom, parent);
  }

  /** What the content of `parent` can have, or that of an element that isn't created yet. */
  #rulesFor(parent: IDomElement | undefined): Parameters<typeof readList>[1] {
    return { findExisting: (item) => this.#findExisting(parent, item) };
  }

  /** @throws {TypeError} If `item` is one of our elements, but can't move in `parent`. */
  #findExisting(parent: IDomElement | undefined, item: object): IDomElement | undefined {
    const origin = originOf(item);
    if (origin === undefined) return undefined;
    const { dom, document } = origin;
    if (document !== this.#context.document) {
      throw new TypeError("An element of another page can't be added: create one with this page");
    }
    this.assertIsNotBody(dom);
    assertIsNotIn(dom, parent);
    return dom;
  }
}

/** @throws {TypeError} If `parent`, when there is one, is `child` or is inside of it. */
function assertIsNotIn(child: IDomElement, parent: IDomElement | undefined): void {
  // Not `ancestryOf()`: this is for every element that is added.
  for (let dom = parent ?? null; dom !== null; dom = dom.parentElement) {
    if (dom === child) throw new TypeError("An element can't contain itself");
  }
}
