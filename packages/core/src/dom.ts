// The part of the DOM that a page is built on. The real document has it, and so does the one that
// tests use (memory-document.ts): everything above is the same code in both modes.

/** Where events are listened to. */
export interface IDomEventTarget {
  /** With `isCapture`, it also gets the events of what is inside that don't go to the parents. */
  addEventListener(type: string, listener: (event: IDomEvent) => void, isCapture?: boolean): void;
  removeEventListener(
    type: string,
    listener: (event: IDomEvent) => void,
    isCapture?: boolean,
  ): void;
}

/** What every event has, and what only some have. */
export interface IDomEvent {
  readonly type: string;
  readonly target: unknown;
  /** Whether a listener called `preventDefault()`. */
  readonly defaultPrevented: boolean;
  preventDefault(): void;
  stopPropagation(): void;
  readonly key?: string;
  readonly code?: string;
  readonly repeat?: boolean;
  readonly isComposing?: boolean;
  readonly ctrlKey?: boolean;
  readonly altKey?: boolean;
  readonly shiftKey?: boolean;
  readonly metaKey?: boolean;
  readonly clientX?: number;
  readonly clientY?: number;
  readonly button?: number;
  getModifierState?(key: string): boolean;
}

/** The styles of an element itself. */
export interface IDomStyle {
  /** All of them. */
  cssText: string;
  /** The value of a style, without its priority: `""` when it has none. */
  getPropertyValue(name: string): string;
  setProperty(name: string, value: string, priority?: string): void;
  removeProperty(name: string): void;
}

/** What an element can contain. */
export type DomContent = IDomElement | string;

/** An element. */
export interface IDomElement extends IDomEventTarget {
  readonly localName: string;
  readonly namespaceURI: string | null;
  readonly parentElement: IDomElement | null;
  /** Whether it is on a page. */
  readonly isConnected: boolean;
  readonly textContent: string | null;
  readonly style: IDomStyle;
  /** The elements that are directly inside. */
  readonly children: ArrayLike<IDomElement>;
  getAttributeNames(): Iterable<string>;
  getAttribute(name: string): string | null;
  setAttribute(name: string, value: string): void;
  removeAttribute(name: string): void;
  getElementsByTagName(name: string): ArrayLike<IDomElement>;
  append(...content: readonly DomContent[]): void;
  prepend(...content: readonly DomContent[]): void;
  before(...content: readonly DomContent[]): void;
  after(...content: readonly DomContent[]): void;
  replaceChildren(...content: readonly DomContent[]): void;
  replaceWith(other: IDomElement): void;
  /** A new element with the same attributes, and nothing inside. */
  cloneNode(): IDomElement;
  remove(): void;
  focus(): void;
  blur(): void;
}

/** An element with a value: a field, a list, an option or a radio button. */
export interface IDomValueElement extends IDomElement {
  value: string;
}

/** A checkbox, or a radio button. */
export interface IDomCheckableElement extends IDomValueElement {
  checked: boolean;
}

/** The document of a page: its body, and what makes and finds elements. */
export interface IDomDocument extends IDomEventTarget {
  /** `null` while the browser is still reading what comes before the body. */
  readonly body: IDomElement | null;
  /** The element with the focus, or the body when there is none. */
  readonly activeElement: IDomElement | null;
  createElement(name: string): IDomElement;
  getElementById(id: string): IDomElement | null;
  getElementsByTagName(name: string): ArrayLike<IDomElement>;
}
