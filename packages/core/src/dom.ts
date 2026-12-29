// The part of the DOM that a page is built on. The real document has it, and so does the one that
// tests use (memory-document.ts): everything above is the same code in both modes.

/** Where events are listened to. */
export interface IDomEventTarget {
  addEventListener(type: string, listener: (event: IDomEvent) => void): void;
  removeEventListener(type: string, listener: (event: IDomEvent) => void): void;
}

/** What every event has, and what only some have. */
export interface IDomEvent {
  readonly target: unknown;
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

export interface IDomElement extends IDomEventTarget {
  readonly localName: string;
  readonly namespaceURI: string | null;
  readonly parentElement: IDomElement | null;
  /** Whether it is on a page. */
  readonly isConnected: boolean;
  textContent: string | null;
  getAttribute(name: string): string | null;
  setAttribute(name: string, value: string): void;
  removeAttribute(name: string): void;
  getElementsByTagName(name: string): ArrayLike<IDomElement>;
  append(child: IDomElement): void;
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

export interface IDomDocument extends IDomEventTarget {
  /** `null` while the browser is still reading what comes before the body. */
  readonly body: IDomElement | null;
  createElement(name: string): IDomElement;
  getElementById(id: string): IDomElement | null;
  getElementsByTagName(name: string): ArrayLike<IDomElement>;
}
