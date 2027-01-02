import type { IDomDocument, IDomElement, IDomEvent, IDomStyle } from "./dom.ts";

// What only a browser has, and that a swap uses.

export interface IBox {
  readonly top: number;
  readonly left: number;
  readonly bottom: number;
  readonly height: number;
}

export interface IStyles extends IDomStyle {
  getPropertyPriority(name: string): string;
}

interface INativeOption {
  readonly value: string;
  selected: boolean;
}

export interface INativeElement extends IDomElement {
  readonly parentElement: INativeElement | null;
  readonly nextElementSibling: INativeElement | null;
  readonly style: IStyles;
  readonly offsetWidth: number;
  readonly offsetHeight: number;
  scrollTop: number;
  scrollLeft: number;
  querySelectorAll(selector: string): ArrayLike<INativeElement>;
  matches(selector: string): boolean;
  focus(options?: { readonly preventScroll: boolean }): void;
  getBoundingClientRect(): IBox;
  dispatchEvent(event: unknown): boolean;
}

/** A field: each kind has some of it. */
export interface INativeField extends INativeElement {
  value: string;
  checked?: boolean;
  files?: unknown;
  readonly options?: ArrayLike<INativeOption>;
  /** `null` when it has no text to select. */
  readonly selectionStart?: number | null;
  readonly selectionEnd?: number | null;
  readonly selectionDirection?: string | null;
  setSelectionRange(start: number, end: number, direction?: string): void;
}

export interface INativeEvent extends IDomEvent {
  stopImmediatePropagation(): void;
}

type Listener = (event: INativeEvent) => void;

interface IListening {
  addEventListener(type: string, listener: Listener, isCapture?: boolean): void;
  removeEventListener(type: string, listener: Listener, isCapture?: boolean): void;
}

type EventClass = new (type: string, init: object) => unknown;

export interface INativeBoxSize {
  readonly inlineSize: number;
  readonly blockSize: number;
}

interface INativeResize {
  readonly borderBoxSize: readonly INativeBoxSize[];
}

interface INativeResizeObserver {
  observe(dom: IDomElement, options: { readonly box: "border-box" }): void;
  disconnect(): void;
}

interface INativeComputedStyles extends IStyles {
  readonly writingMode: string;
}

export interface INativeSelection {
  toString(): string;
  getRangeAt(index: number): {
    readonly commonAncestorContainer: IDomElement | { readonly parentElement: IDomElement | null };
  };
}

export interface INativeWindow extends IListening {
  readonly innerWidth: number;
  readonly innerHeight: number;
  readonly ResizeObserver: new (
    callback: (entries: readonly INativeResize[]) => void,
  ) => INativeResizeObserver;
  readonly Event: EventClass;
  readonly MouseEvent: EventClass;
  getComputedStyle(dom: IDomElement): INativeComputedStyles;
  requestAnimationFrame?(callback: () => void): number;
  setTimeout(callback: () => void, delay: number): unknown;
}

type Unlistening = Omit<IDomDocument, keyof IListening>;

export interface INativeDocument extends Unlistening, IListening {
  readonly activeElement: INativeField | null;
  /** The window that shows it. */
  readonly defaultView: INativeWindow;
  readonly visibilityState: string;
  getSelection(): INativeSelection | null;
}
