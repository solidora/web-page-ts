import type { IDomDocument, IDomElement, IDomEvent } from "./dom.ts";

// What only a browser has, and that a swap uses.

export interface IBox {
  readonly top: number;
  readonly left: number;
  readonly bottom: number;
  readonly height: number;
}

export interface IStyles {
  getPropertyValue(name: string): string;
  getPropertyPriority(name: string): string;
  setProperty(name: string, value: string, priority?: string): void;
}

interface INativeOption {
  readonly value: string;
  selected: boolean;
}

export interface INativeElement extends IDomElement {
  readonly parentElement: INativeElement | null;
  readonly nextElementSibling: INativeElement | null;
  readonly style: IStyles;
  scrollTop: number;
  scrollLeft: number;
  after(other: IDomElement): void;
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

export interface INativeWindow extends IListening {
  readonly Event: EventClass;
  readonly MouseEvent: EventClass;
  getComputedStyle(dom: IDomElement): IStyles;
  requestAnimationFrame?(callback: () => void): number;
  setTimeout(callback: () => void, delay: number): unknown;
}

type Unlistening = Omit<IDomDocument, keyof IListening>;

export interface INativeDocument extends Unlistening, IListening {
  readonly activeElement: INativeField | null;
  /** The window that shows it. */
  readonly defaultView: INativeWindow;
}
