import type { IDomElement, IDomEvent } from "./dom.ts";
import type { EventName, IModifiers, InsideEventName, PointerButton } from "./event-types.ts";
import type { AnyElement, ElementKind } from "./types.ts";

/** The names of the buttons, by their number in the DOM. */
const BUTTONS: readonly PointerButton[] = ["primary", "middle", "secondary"];

const modifiersOf = (event: IDomEvent): IModifiers =>
  Object.freeze({
    control: event.ctrlKey as boolean,
    alt: event.altKey as boolean,
    shift: event.shiftKey as boolean,
    meta: event.metaKey as boolean,
  });

const readKeyEvent = (event: IDomEvent): object => ({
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

export const isOpen = (dom: IDomElement): boolean => dom.getAttribute("open") !== null;

const readOpen = (event: IDomEvent): object => ({ open: isOpen(event.target as IDomElement) });

/** An event that code can listen to. */
export interface IEventDefinition {
  /** Its name in the DOM. */
  readonly type: string;
  /** What this event has more than the others. */
  readonly read: (event: IDomEvent, target: AnyElement) => object;
  /** Whether it stays on its element, and doesn't go to the parents. */
  readonly isOwn?: boolean;
  /** Whether the browser has already done all that it does: nothing can be skipped. */
  readonly isDone?: boolean;
}

/** The events that the DOM gives to their element, or to one around it. */
export type SentEventName = InsideEventName;

/** The events that come from elsewhere: only the element that listens is concerned. */
export type WatchedEventName = Exclude<EventName, SentEventName>;

/** The kinds that say when what they show is there. */
export const LOADING_KINDS: readonly ElementKind[] = ["embed", "iframe", "img", "object", "track"];

/** The kinds that say when what they show is missing. */
export const FAILING_KINDS: readonly ElementKind[] = [
  "audio",
  "img",
  "object",
  "source",
  "track",
  "video",
];

export const SENT: Readonly<Record<SentEventName, IEventDefinition>> = {
  click: { type: "click", read: readPointer },
  pointerDown: { type: "pointerdown", read: readPointer },
  pointerMove: { type: "pointermove", read: readPointer },
  pointerUp: { type: "pointerup", read: readPointer },
  pointerEnter: { type: "pointerenter", read: readPointer, isOwn: true },
  pointerLeave: { type: "pointerleave", read: readPointer, isOwn: true },
  keyDown: { type: "keydown", read: readKeyEvent },
  keyUp: { type: "keyup", read: readKeyEvent },
  valueChanging: { type: "input", read: readValue, isDone: true },
  valueChanged: { type: "change", read: readValue, isDone: true },
  focused: { type: "focus", read: readNothing, isOwn: true },
  unfocused: { type: "blur", read: readNothing, isOwn: true },
  openChanged: { type: "toggle", read: readOpen, isOwn: true },
  loaded: { type: "load", read: readNothing, isOwn: true },
  loadFailed: { type: "error", read: readNothing, isOwn: true },
};

/** The only kinds that have some events. */
export const KINDS_OF_EVENTS: Readonly<Partial<Record<EventName, readonly ElementKind[]>>> = {
  openChanged: ["details"],
  loaded: LOADING_KINDS,
  loadFailed: FAILING_KINDS,
  visibilityChanged: ["body"],
  selectionChanged: ["body"],
};

export const isSent = (event: EventName): event is SentEventName => Object.hasOwn(SENT, event);
