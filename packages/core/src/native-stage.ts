import { ancestryOf } from "./ancestry.ts";
import type { IDomElement } from "./dom.ts";
import { holdAttributes, releaseAttributes } from "./held-attributes.ts";
import type { INativeDocument, INativeEvent, INativeField } from "./native-dom.ts";
import { NativeLayer } from "./native-layer.ts";
import { NativeUserInput } from "./native-user-input.ts";
import { type ISwapStage, type IStagedSwap, type Continuation, continuationOf } from "./swap.ts";

/** What a swap continues: each old element with an id, and what comes after it. */
interface ISwapped {
  readonly from: INativeField;
  readonly to: INativeField;
  readonly olds: readonly INativeField[];
  readonly continued: Continuation<INativeField>;
}

const readSwapped = (from: INativeField, to: INativeField): ISwapped => ({
  from,
  to,
  olds: [from, ...(Array.from(from.querySelectorAll("[id]")) as INativeField[])],
  continued: continuationOf(from, to),
});

/** How long to wait for a frame, in milliseconds: a page that isn't visible has none. */
const LONGEST_FRAME = 100;

/** Calls `callback` once the browser has computed and drawn the next frame. */
function afterFrame({ defaultView: view }: INativeDocument, callback: () => void): void {
  let isDone = false;
  const call = (): void => {
    if (!isDone) callback();
    isDone = true;
  };
  view.requestAnimationFrame?.(() => view.setTimeout(call, 0));
  view.setTimeout(call, LONGEST_FRAME);
}

const FOCUS_EVENTS = ["blur", "change", "focus", "focusin", "focusout"];

/** Runs `act`, whose focus events are not something that the user did. */
function withoutFocusEvents({ defaultView: view }: INativeDocument, act: () => void): void {
  const stop = (event: INativeEvent): void => event.stopImmediatePropagation();
  for (const type of FOCUS_EVENTS) view.addEventListener(type, stop, true);
  try {
    act();
  } finally {
    for (const type of FOCUS_EVENTS) view.removeEventListener(type, stop, true);
  }
}

/** Reads how far the old elements are scrolled. Returns what scrolls the new ones as far. */
function readScroll({ olds, continued }: ISwapped): () => void {
  const scrolled = olds
    .filter(({ scrollTop, scrollLeft }) => scrollTop !== 0 || scrollLeft !== 0)
    .map((dom) => ({ to: continued(dom), top: dom.scrollTop, left: dom.scrollLeft }));
  return () => {
    for (const { to, top, left } of scrolled) {
      if (to !== undefined) Object.assign(to, { scrollTop: top, scrollLeft: left });
    }
  };
}

/** Reads what has the focus. Returns what gives it to the same element of the new version. */
function readFocus(
  { activeElement: from }: INativeDocument,
  { olds, continued }: ISwapped,
): () => void {
  const to = from !== null && olds.includes(from) ? continued(from) : undefined;
  if (from === null || to === undefined) return () => {};
  const { selectionStart: start, selectionEnd: end, selectionDirection: direction } = from;
  return () => {
    to.focus({ preventScroll: true });
    // A field without a text, such as a number, has no selection.
    if (typeof start === "number") to.setSelectionRange(start, end!, direction!);
  };
}

/** Swaps the elements of a browser's page. */
export class NativeStage implements ISwapStage {
  readonly #document: INativeDocument;
  readonly #input: NativeUserInput;
  /** What is on the page but not for the user: versions that wait, and those just replaced. */
  readonly #concealed = new Set<IDomElement>();
  /** What cancels each version that waits, by the element that it is for. */
  readonly #waiting = new Map<IDomElement, Set<() => void>>();
  /** What ends each swap that was just done, by its two versions. */
  readonly #ending = new Map<IDomElement, () => void>();

  constructor(document: INativeDocument) {
    this.#document = document;
    this.#input = new NativeUserInput(document);
  }

  readonly isConcealed = (dom: IDomElement): boolean => {
    if (this.#concealed.size === 0) return false;
    for (const one of ancestryOf(dom)) if (this.#concealed.has(one)) return true;
    return false;
  };

  readonly finish = (dom: IDomElement): void => {
    if (this.#ending.size === 0) return;
    for (const one of ancestryOf(dom)) this.#ending.get(one)?.();
  };

  readonly settle = (dom: IDomElement): void => {
    this.#ending.get(dom)?.();
    for (const cancel of this.#waiting.get(dom) ?? []) cancel();
  };

  readonly stage = async (current: IDomElement, next: IDomElement): Promise<IStagedSwap> => {
    const [from, to] = [current, next] as readonly IDomElement[] as readonly [
      INativeField,
      INativeField,
    ];
    this.finish(from);
    const layer = new NativeLayer(this.#document, from, to);
    holdAttributes(to);
    this.#concealed.add(to);
    const cancel = (): void => {
      this.#waiting.get(from)?.delete(cancel);
      this.#concealed.delete(to);
      to.remove();
      layer.release();
      releaseAttributes(to);
    };
    if (!layer.place()) {
      cancel();
      return { show: () => this.#replace(from, to), cancel: () => {} };
    }
    this.#waiting.set(from, (this.#waiting.get(from) ?? new Set()).add(cancel));
    await new Promise<void>((resolve) => afterFrame(this.#document, resolve));
    return {
      show: () => {
        // The code may have moved the old version since.
        if (this.#waiting.get(from)?.delete(cancel)) this.#show(from, to, layer);
        else this.#replace(from, to);
      },
      cancel,
    };
  };

  /** Without a layer: the browser draws the new version from now on. */
  #replace(from: INativeField, to: INativeField): void {
    const swapped = readSwapped(from, to);
    const scroll = readScroll(swapped);
    const focus = readFocus(this.#document, swapped);
    this.#input.replace(from);
    withoutFocusEvents(this.#document, () => {
      from.replaceWith(to);
      this.#input.carry(swapped.olds, swapped.continued);
      scroll();
      focus();
    });
    this.settle(from);
  }

  #show(from: INativeField, to: INativeField, layer: NativeLayer): void {
    const swapped = readSwapped(from, to);
    const scroll = readScroll(swapped);
    layer.show(() => {
      holdAttributes(from);
      releaseAttributes(to);
    });
    this.#concealed.delete(to);
    this.#concealed.add(from);
    this.#input.replace(from);
    this.#input.carry(swapped.olds, swapped.continued);
    scroll();
    const end = (): void => {
      if (this.#ending.delete(from)) this.#end(swapped, layer);
      this.#ending.delete(to);
    };
    this.#ending.set(from, end).set(to, end);
    afterFrame(this.#document, end);
  }

  /** The keyboard and the pointer were still on the old version, for one frame. */
  #end(swapped: ISwapped, layer: NativeLayer): void {
    const { from, olds, continued } = swapped;
    this.#input.carry(olds, continued);
    const focus = readFocus(this.#document, swapped);
    withoutFocusEvents(this.#document, () => {
      layer.release();
      focus();
      from.remove();
    });
    this.#concealed.delete(from);
    this.settle(from);
    this.#waiting.delete(from);
  }
}
