import type { IDomElement } from "./dom.ts";
import type { ISize } from "./event-types.ts";
import type { MemoryDocument } from "./memory-document.ts";
import type { MemoryElement } from "./memory-element.ts";
import { MemoryEventTarget, sendEvent } from "./memory-events.ts";
import { type IPageView, type ISelected, NOTHING_SELECTED } from "./view.ts";

const isSameSize = (one: ISize, other: ISize): boolean =>
  one.width === other.width && one.height === other.height;

/** The window of a page in memory: only the actor changes it. */
export class MemoryView implements IPageView {
  readonly window: MemoryEventTarget = new MemoryEventTarget();
  size: ISize = Object.freeze({ width: 1024, height: 768 });
  isVisible = true;
  selected: ISelected = NOTHING_SELECTED;
  readonly #document: MemoryDocument;
  readonly #sizes = new WeakMap<IDomElement, ISize>();
  readonly #observers = new WeakMap<IDomElement, Set<(size: ISize) => void>>();

  constructor(document: MemoryDocument) {
    this.#document = document;
  }

  readonly observeSize = (dom: IDomElement, tell: (size: ISize) => void): (() => void) => {
    const observers = this.#observers.get(dom) ?? new Set();
    this.#observers.set(dom, observers.add(tell));
    return () => observers.delete(tell);
  };

  resize(size: ISize): void {
    if (isSameSize(this.size, size)) return;
    this.size = size;
    sendEvent([this.window], "resize");
  }

  resizeElement(element: MemoryElement, size: ISize): void {
    const known = this.#sizes.get(element);
    if (known !== undefined && isSameSize(known, size)) return;
    this.#sizes.set(element, size);
    const observers = this.#observers.get(element) ?? [];
    for (const tell of Array.from(observers)) tell(size);
  }

  setVisible(isVisible: boolean): void {
    if (this.isVisible === isVisible) return;
    this.isVisible = isVisible;
    sendEvent([this.#document], "visibilitychange");
  }

  select(selected: ISelected): void {
    this.selected = selected;
    sendEvent([this.#document], "selectionchange");
  }

  /** Returns whether the code asks the user to confirm. */
  leave(): boolean {
    return sendEvent([this.window], "beforeunload");
  }
}
