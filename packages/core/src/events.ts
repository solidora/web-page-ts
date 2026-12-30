import type { IDomElement, IDomEvent, IDomEventTarget } from "./dom.ts";
import { ancestryOf, isElement } from "./ancestry.ts";
import type { IEventListener, IModifiers, IPageEvent, PointerButton } from "./event-types.ts";
import { isSelected, readSelectors, type SelectorParts } from "./selector.ts";
import { type IShortcutKeys, matchesShortcut, readShortcut } from "./shortcut.ts";
import type { AnyElement } from "./types.ts";
import { assertFunction } from "./validation.ts";

/** What can listen: an element or the document. */
type IDomRoot = IDomEventTarget & Pick<IDomElement, "getElementsByTagName">;

/** What a receiver needs from its page. */
export interface IEventContext {
  /** Whether `ControlOrMeta` is Command. */
  readonly isMac: boolean;
  /** Our element for `dom`, or for its nearest parent that is of one of our kinds. */
  readonly nearestTo: (dom: unknown) => AnyElement;
}

/** The names of the buttons, by their number in the DOM. */
const BUTTONS: readonly PointerButton[] = ["primary", "middle", "secondary"];

const modifiersOf = (event: IDomEvent): IModifiers =>
  Object.freeze({
    control: event.ctrlKey as boolean,
    alt: event.altKey as boolean,
    shift: event.shiftKey as boolean,
    meta: event.metaKey as boolean,
  });

const readKey = (event: IDomEvent): object => ({
  key: event.key,
  isRepeated: event.repeat,
  modifiers: modifiersOf(event),
});

function readPointer(event: IDomEvent): object {
  const button = event.button as number;
  const isNone = button < 0;
  return {
    position: Object.freeze({ x: event.clientX, y: event.clientY }),
    button: isNone ? undefined : (BUTTONS[button] ?? "extra"),
    buttonNumber: isNone ? undefined : button + 1,
    modifiers: modifiersOf(event),
  };
}

function readValue(_: IDomEvent, target: AnyElement): object {
  if (target.kind === "checkbox" || target.kind === "radio") return { checked: target.checked };
  return "value" in target ? { value: target.value } : {};
}

const readNothing = (): object => ({});

const isOpen = (dom: IDomElement): boolean => dom.getAttribute("open") !== null;

const readOpen = (event: IDomEvent): object => ({ open: isOpen(event.target as IDomElement) });

/** An event that code can listen to. */
interface IListening {
  readonly type: string;
  /** What this event has more than the others. */
  readonly read: (event: IDomEvent, target: AnyElement) => object;
  /** Whether it stays on its element, and doesn't go to the parents. */
  readonly isOwn?: boolean;
}

/** The name of each method that listens. */
export type ListeningMethod =
  | "onClick"
  | "onPointerDown"
  | "onPointerMove"
  | "onPointerUp"
  | "onPointerEnter"
  | "onPointerLeave"
  | "onKeyDown"
  | "onKeyUp"
  | "onValueChanging"
  | "onValueChanged"
  | "onFocused"
  | "onUnfocused"
  | "onOpenChanged";

const LISTENINGS: Readonly<Record<ListeningMethod, IListening>> = {
  onClick: { type: "click", read: readPointer },
  onPointerDown: { type: "pointerdown", read: readPointer },
  onPointerMove: { type: "pointermove", read: readPointer },
  onPointerUp: { type: "pointerup", read: readPointer },
  onPointerEnter: { type: "pointerenter", read: readPointer, isOwn: true },
  onPointerLeave: { type: "pointerleave", read: readPointer, isOwn: true },
  onKeyDown: { type: "keydown", read: readKey },
  onKeyUp: { type: "keyup", read: readKey },
  onValueChanging: { type: "input", read: readValue },
  onValueChanged: { type: "change", read: readValue },
  onFocused: { type: "focus", read: readNothing, isOwn: true },
  onUnfocused: { type: "blur", read: readNothing, isOwn: true },
  onOpenChanged: { type: "toggle", read: readOpen, isOwn: true },
};

const LISTENING_METHODS = Object.keys(LISTENINGS) as readonly ListeningMethod[];

export const isListeningMethod = (name: string): name is ListeningMethod =>
  Object.hasOwn(LISTENINGS, name);

type Handler = (event: object) => void;

/** What a call of one of these methods asks for. */
interface IListeningRequest {
  /** What to listen to inside, or `undefined` for the receiver itself. */
  readonly selectors: readonly SelectorParts[] | undefined;
  readonly shortcut: IShortcutKeys | undefined;
  readonly handler: Handler;
}

/** The first argument is a selector: a shortcut starts with a capital letter, or is a digit. */
const startsWithSelector = (method: ListeningMethod, [first]: readonly unknown[]): boolean =>
  typeof first === "string" && (method !== "onKeyDown" || /^[^A-Z\d]/.test(first));

/** Takes the selector off `args`, if it starts with one. */
function takeSelectors(
  method: ListeningMethod,
  args: unknown[],
): readonly SelectorParts[] | undefined {
  if (!startsWithSelector(method, args)) return undefined;
  const selectors = readSelectors(args.shift());
  const isDetails = (parts: SelectorParts): boolean => parts[parts.length - 1].kind === "details";
  if (method === "onOpenChanged" && !selectors.every(isDetails)) {
    throw new TypeError('onOpenChanged() only takes a selector of "details"');
  }
  return selectors;
}

/**
 * Reads the arguments of a method that listens: a selector and a shortcut, if any, and a function.
 * @throws {TypeError} If one of them is wrong.
 */
export function readListening(
  method: ListeningMethod,
  args: readonly unknown[],
  isMac: boolean,
): IListeningRequest {
  const others = [...args];
  const selectors = takeSelectors(method, others);
  const shortcut =
    method === "onKeyDown" && typeof others[0] === "string"
      ? readShortcut(others.shift(), isMac)
      : undefined;
  const [handler] = others;
  assertFunction("The handler", handler);
  return { selectors, shortcut, handler: handler as Handler };
}

/** Finds the element that an event is for, if any. */
type Finder = (event: IDomEvent) => IDomElement | undefined;

const matches = (dom: IDomElement, selectors: readonly SelectorParts[]): boolean =>
  selectors.some((parts) => isSelected(dom, parts));

/** The nearest element from the target up that `selectors` finds, inside of `source`. */
const findInside =
  (source: unknown, selectors: readonly SelectorParts[]): Finder =>
  ({ target }) => {
    if (!isElement(target)) return undefined;
    for (const dom of ancestryOf(target)) {
      if (dom === source) return undefined;
      if (matches(dom, selectors)) return dom;
    }
    return undefined;
  };

/** The target itself, for what stays on its element. */
const findTarget =
  (source: unknown, selectors: readonly SelectorParts[]): Finder =>
  ({ target }) =>
    target !== source && isElement(target) && matches(target, selectors) ? target : undefined;

/** Whether each "details" that we created was open then. */
const openAtFirst = new WeakMap<object, boolean>();

/** Keeps whether a new "details" is open: a browser says it later, as if it had just opened. */
export function noteOpen(dom: IDomElement): void {
  if (dom.localName === "details") openAtFirst.set(dom, isOpen(dom));
}

/** Whether what `dom` last told isn't true any more: a browser also says what is already known. */
function createOpenFilter(source: IDomRoot): (dom: IDomElement) => boolean {
  const told = new WeakMap<IDomElement, boolean>();
  const known = Array.from(source.getElementsByTagName("details"));
  for (const dom of isElement(source) ? [source, ...known] : known) told.set(dom, isOpen(dom));
  return (dom) => {
    const isNew = (told.get(dom) ?? openAtFirst.get(dom)) !== isOpen(dom);
    told.set(dom, isOpen(dom));
    return isNew;
  };
}

function createFinder(
  source: unknown,
  selectors: readonly SelectorParts[] | undefined,
  isOwn: boolean,
): Finder {
  if (selectors === undefined) return () => source as IDomElement;
  return (isOwn ? findTarget : findInside)(source, selectors);
}

/** What filters the elements of an event: only a "details" may have nothing new to tell. */
const createFilter = (source: IDomRoot, method: ListeningMethod): ((dom: IDomElement) => boolean) =>
  method === "onOpenChanged" ? createOpenFilter(source) : () => true;

/**
 * Listens to the events of `source`, an element or the page, and gives them as ours. `args` are
 * those of the method: a selector and a shortcut, if any, and a function.
 * @throws {TypeError} If one of them is wrong.
 */
export function listen(
  source: IDomRoot,
  context: IEventContext,
  method: ListeningMethod,
  args: readonly unknown[],
): IEventListener {
  const listening = LISTENINGS[method];
  const { type, isOwn = false } = listening;
  const { selectors, shortcut, handler } = readListening(method, args, context.isMac);
  const isInside = selectors !== undefined;
  if (isOwn && !isInside && !isElement(source)) {
    throw new TypeError(
      `${method}() of the page takes a selector first: this event stays on its element`,
    );
  }
  const find = createFinder(source, selectors, isOwn);
  const isNews = createFilter(source, method);
  const listener = (event: IDomEvent): void => {
    if (!isExpected(event, shortcut, context.isMac)) return;
    const dom = find(event);
    if (dom !== undefined && isNews(dom)) handler(readEvent(listening, context, event, dom));
  };
  // What stays on an element doesn't come up to `source`, but goes through it on its way down.
  const isCapture = isOwn && isInside;
  source.addEventListener(type, listener, isCapture);
  const dispose = (): void => source.removeEventListener(type, listener, isCapture);
  return Object.freeze({ dispose, [Symbol.dispose]: dispose });
}

function isExpected(
  event: IDomEvent,
  shortcut: IShortcutKeys | undefined,
  isMac: boolean,
): boolean {
  // Chrome sends a "keydown" without a key when it fills a field by itself.
  if (event.type.startsWith("key") && event.key === undefined) return false;
  return shortcut === undefined || matchesShortcut(shortcut, event, isMac);
}

/** Our event for the one of the DOM that `dom`, an element or the page, listened to. */
function readEvent(
  { read, isOwn = false }: IListening,
  context: IEventContext,
  event: IDomEvent,
  dom: IDomElement,
): Readonly<IPageEvent> {
  const target = context.nearestTo(event.target);
  return Object.freeze({
    ...(isElement(dom) && { element: context.nearestTo(dom) }),
    target,
    skipBrowserAction: () => event.preventDefault(),
    stop: () => {
      // On its way down, this would hide it from its own element.
      if (!isOwn) event.stopPropagation();
    },
    ...read(event, target),
  }) as IPageEvent;
}

/** Gives to `prototype` each method that listens, from its name and what it is called with. */
export function defineListening<T extends object>(
  prototype: T,
  call: (receiver: T, method: ListeningMethod, args: readonly unknown[]) => unknown,
): void {
  for (const method of LISTENING_METHODS) {
    Object.defineProperty(prototype, method, {
      configurable: true,
      value(this: T, ...args: readonly unknown[]) {
        return call(this, method, args);
      },
    });
  }
}
