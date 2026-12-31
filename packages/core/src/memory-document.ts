import type { IDomDocument } from "./dom.ts";
import { type IOwnerDocument, MemoryElement } from "./memory-element.ts";
import { type EventDetails, MemoryEventTarget, sendEvent, sendOwnEvent } from "./memory-events.ts";
import { type ISwapStage, continuationOf } from "./swap.ts";

/** The document of a page in memory, without layout, style or script. */
export class MemoryDocument extends MemoryEventTarget implements IDomDocument, IOwnerDocument {
  readonly body: MemoryElement = new MemoryElement("body", this);
  #focused: MemoryElement | undefined;

  createElement(name: string): MemoryElement {
    return new MemoryElement(name, this);
  }

  getElementById(id: string): MemoryElement | null {
    const all = [this.body, ...this.body.descendants];
    return all.find((element) => element.getAttribute("id") === id) ?? null;
  }

  getElementsByTagName(name: string): readonly MemoryElement[] {
    const inside = this.body.getElementsByTagName(name);
    return name === "body" || name === "*" ? [this.body, ...inside] : inside;
  }

  /** The element with the focus. One that was removed or disabled doesn't have it any more. */
  get focused(): MemoryElement | undefined {
    return this.#focused?.isFocusable ? this.#focused : undefined;
  }

  get activeElement(): MemoryElement {
    return this.focused ?? this.body;
  }

  /** Gives the focus to `element`, or to none. */
  moveFocus(element: MemoryElement | undefined): void {
    if (this.focused === element) return;
    this.#takeFocus();
    // A listener may have given the focus to another element, or removed this one.
    if (element === undefined || this.focused !== undefined || !element.isFocusable) return;
    this.#focused = element;
    this.sendOwn(element, "focus");
  }

  #takeFocus(): void {
    const { focused } = this;
    this.#focused = undefined;
    if (focused === undefined) return;
    this.finishChange(focused);
    this.sendOwn(focused, "blur");
  }

  dropFocus(element: MemoryElement): void {
    if (this.#focused?.ancestry.includes(element)) this.#focused = undefined;
  }

  /** Shows `next` in place of `current`: what goes on in one goes on in the other. */
  swap(current: MemoryElement, next: MemoryElement): void {
    const { focused } = this;
    const continued = continuationOf(current, next);
    current.replaceWith(next);
    const olds: readonly MemoryElement[] = [current, ...current.descendants];
    for (const from of olds) from.giveWay(continued(from));
    // Not an event: the user didn't move.
    this.#focused = focused?.latest;
  }

  /** Says that the user is done with changing `element`, if they did. */
  finishChange(element: MemoryElement): void {
    if (element.finishChange()) this.send(element, "change");
  }

  /**
   * Sends an event to `element`, its parents and the page. Returns whether a listener called
   * `preventDefault()`.
   */
  send(element: MemoryElement, type: string, details?: EventDetails): boolean {
    return sendEvent([...element.ancestry, this], type, details);
  }

  /** Sends an event that stays on `element`. What is around only sees it on its way down. */
  sendOwn(element: MemoryElement, type: string, details?: EventDetails): void {
    const page = element.isOnPage ? [this] : [];
    sendOwnEvent([element, ...element.ancestry.slice(1), ...page], type, details);
  }
}

/** Swaps the elements of a page in memory: there is nothing to draw in advance. */
export const createMemoryStage = (document: MemoryDocument): ISwapStage => ({
  stage: async (current, next) => ({
    show: () => document.swap(current as MemoryElement, next as MemoryElement),
    cancel: () => {},
  }),
  isConcealed: () => false,
  settle: () => {},
  finish: () => {},
});
