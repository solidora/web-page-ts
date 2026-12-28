import type { IDomEvent, IDomEventTarget } from "./dom.ts";
import { matchesShortcut, readShortcut } from "./shortcut.ts";
import type {
  AnyElement,
  IEventListener,
  IFocusEventReceiver,
  IKeyEvent,
  IModifierKeys,
  IPageEvent,
  IPageEventReceiver,
  IPagePointerEvent,
} from "./types.ts";
import { assertFunction } from "./validation.ts";

/** What a receiver needs from its page. */
export interface IEventContext {
  /** Whether `ControlOrMeta` is Command. */
  readonly isMac: boolean;
  /** Our element for the target of `event`. */
  readonly targetOf: (event: IDomEvent) => AnyElement;
}

const pageEventOf = (context: IEventContext, event: IDomEvent): IPageEvent => ({
  target: context.targetOf(event),
  preventDefault: () => event.preventDefault(),
  stopPropagation: () => event.stopPropagation(),
});

const modifiersOf = (event: IDomEvent): IModifierKeys => ({
  ctrlKey: event.ctrlKey as boolean,
  altKey: event.altKey as boolean,
  shiftKey: event.shiftKey as boolean,
  metaKey: event.metaKey as boolean,
});

const keyEventOf = (context: IEventContext, event: IDomEvent): IKeyEvent =>
  Object.freeze({
    ...pageEventOf(context, event),
    ...modifiersOf(event),
    key: event.key as string,
    repeat: event.repeat as boolean,
  });

const pointerEventOf = (context: IEventContext, event: IDomEvent): IPagePointerEvent =>
  Object.freeze({
    ...pageEventOf(context, event),
    ...modifiersOf(event),
    clientX: event.clientX as number,
    clientY: event.clientY as number,
    button: event.button as number,
  });

const valueEventOf = (context: IEventContext, event: IDomEvent): IPageEvent =>
  Object.freeze(pageEventOf(context, event));

/** Listens to the events of one element, or of the page. */
export class EventReceiver implements IPageEventReceiver {
  readonly #source: IDomEventTarget;
  readonly #context: IEventContext;

  constructor(source: IDomEventTarget, context: IEventContext) {
    this.#source = source;
    this.#context = context;
  }

  protected listen<TEvent>(
    type: string,
    read: (context: IEventContext, event: IDomEvent) => TEvent,
    handler: (event: TEvent) => void,
    accepts: (event: IDomEvent) => boolean = () => true,
  ): IEventListener {
    assertFunction("The handler", handler);
    const context = this.#context;
    const source = this.#source;
    const listener = (event: IDomEvent): void => {
      if (accepts(event)) handler(read(context, event));
    };
    source.addEventListener(type, listener);
    const dispose = (): void => source.removeEventListener(type, listener);
    return Object.freeze({ dispose, [Symbol.dispose]: dispose });
  }

  onKeyDown(
    shortcutOrHandler: string | ((event: IKeyEvent) => void),
    handler?: (event: IKeyEvent) => void,
  ): IEventListener {
    if (typeof shortcutOrHandler === "function") {
      return this.#listenToKeys("keydown", shortcutOrHandler);
    }
    const { isMac } = this.#context;
    const shortcut = readShortcut(shortcutOrHandler, isMac);
    return this.#listenToKeys("keydown", handler as (event: IKeyEvent) => void, (event) =>
      matchesShortcut(shortcut, event, isMac),
    );
  }

  onKeyUp(handler: (event: IKeyEvent) => void): IEventListener {
    return this.#listenToKeys("keyup", handler);
  }

  #listenToKeys(
    type: string,
    handler: (event: IKeyEvent) => void,
    accepts: (event: IDomEvent) => boolean = () => true,
  ): IEventListener {
    // Chrome sends a "keydown" without a key when it fills a field by itself.
    const isKey = (event: IDomEvent): boolean => event.key !== undefined && accepts(event);
    return this.listen(type, keyEventOf, handler, isKey);
  }

  onClick(handler: (event: IPagePointerEvent) => void): IEventListener {
    return this.listen("click", pointerEventOf, handler);
  }

  onPointerDown(handler: (event: IPagePointerEvent) => void): IEventListener {
    return this.listen("pointerdown", pointerEventOf, handler);
  }

  onPointerMove(handler: (event: IPagePointerEvent) => void): IEventListener {
    return this.listen("pointermove", pointerEventOf, handler);
  }

  onPointerUp(handler: (event: IPagePointerEvent) => void): IEventListener {
    return this.listen("pointerup", pointerEventOf, handler);
  }

  onInput(handler: (event: IPageEvent) => void): IEventListener {
    return this.listen("input", valueEventOf, handler);
  }

  onChange(handler: (event: IPageEvent) => void): IEventListener {
    return this.listen("change", valueEventOf, handler);
  }
}

/** Listens to the events of one element, its focus included. */
export class ElementEventReceiver extends EventReceiver implements IFocusEventReceiver {
  onFocus(handler: (event: IPageEvent) => void): IEventListener {
    return this.listen("focus", valueEventOf, handler);
  }

  onBlur(handler: (event: IPageEvent) => void): IEventListener {
    return this.listen("blur", valueEventOf, handler);
  }
}
