import type { IDomElement } from "./dom.ts";
import { allIn, readAttribute } from "./held-attributes.ts";
import { kindOf } from "./kinds.ts";
import type { IPreparedSwap } from "./types.ts";

/** A new version of an element that is ready to be shown. */
export interface IStagedSwap {
  /** Shows it in place of the old one. */
  readonly show: () => void;
  /** Takes it off the page. */
  readonly cancel: () => void;
}

/** What replaces an element by a new version of it. */
export interface ISwapStage {
  /** Prepares `next`, which has all its content, to replace `current`. */
  readonly stage: (current: IDomElement, next: IDomElement) => Promise<IStagedSwap>;
  /** Whether `dom` is on the page for this only: it has no user, and code can't find it. */
  readonly isConcealed: (dom: IDomElement) => boolean;
  /** Ends what is not finished with `dom`, before something else is done with it. */
  readonly settle: (dom: IDomElement) => void;
  /** Lets the user act on what has just been shown, if `dom` is in it. */
  readonly finish: (dom: IDomElement) => void;
}

const isSame = (from: IDomElement, to: IDomElement | undefined): boolean =>
  to !== undefined &&
  kindOf(from) === kindOf(to) &&
  from.getAttribute("type") === to.getAttribute("type");

/** Gives, for an element of the old version, the one that continues it in the new version. */
export type Continuation<TDom> = (from: TDom) => TDom | undefined;

/** `next` continues `current`, and so does what has the same id, kind and type inside. */
export function continuationOf<TDom extends IDomElement>(
  current: TDom,
  next: TDom,
): Continuation<TDom> {
  let byId: ReadonlyMap<string | null, TDom> | undefined;
  return (from) => {
    if (from === current) return next;
    const id = readAttribute(from, "id");
    if (!id) return undefined;
    // Most swaps have nothing to continue: this is read only once it is needed.
    byId ??= new Map(allIn(next).map((dom) => [readAttribute(dom, "id"), dom]));
    const to = byId.get(id);
    return isSame(from, to) ? to : undefined;
  };
}

/** What `prepareSwap()` gives. */
export class PreparedSwap<TElement> implements IPreparedSwap<TElement> {
  readonly #current: IDomElement;
  readonly #next: TElement;
  readonly #staged: IStagedSwap;
  #isOver = false;

  constructor(current: IDomElement, next: TElement, staged: IStagedSwap) {
    this.#current = current;
    this.#next = next;
    this.#staged = staged;
  }

  swap(): TElement {
    if (this.#isOver) throw new Error("This swap was already done, or disposed of");
    if (!this.#current.isConnected) {
      this.dispose();
      throw new Error("The element to replace is no longer on the page");
    }
    this.#isOver = true;
    this.#staged.show();
    return this.#next;
  }

  dispose(): void {
    if (this.#isOver) return;
    this.#isOver = true;
    this.#staged.cancel();
  }

  [Symbol.dispose](): void {
    this.dispose();
  }
}
