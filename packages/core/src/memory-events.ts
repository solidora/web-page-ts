import type { IDomEvent, IDomEventTarget } from "./dom.ts";

type Listener = (event: IDomEvent) => void;

/** What an event has, but for its target and its methods. */
export type EventDetails = Omit<
  IDomEvent,
  "type" | "target" | "defaultPrevented" | "preventDefault" | "stopPropagation"
>;

/** An event of the page in memory. */
class MemoryEvent implements IDomEvent {
  readonly type: string;
  readonly target: unknown;
  defaultPrevented = false;
  isStopped = false;

  constructor(type: string, target: unknown, details: EventDetails) {
    this.type = type;
    this.target = target;
    Object.assign(this, details);
  }

  preventDefault(): void {
    this.defaultPrevented = true;
  }

  stopPropagation(): void {
    this.isStopped = true;
  }
}

const CAPTURE = "capture ";

/** Keeps listeners, as the DOM's `EventTarget`. */
export class MemoryEventTarget implements IDomEventTarget {
  readonly #listeners = new Map<string, Set<Listener>>();

  addEventListener(type: string, listener: Listener, isCapture = false): void {
    const key = isCapture ? CAPTURE + type : type;
    const listeners = this.#listeners.get(key) ?? new Set();
    this.#listeners.set(key, listeners.add(listener));
  }

  removeEventListener(type: string, listener: Listener, isCapture = false): void {
    this.#listeners.get(isCapture ? CAPTURE + type : type)?.delete(listener);
  }

  /** Calls the listeners of now that are still there at their turn. */
  receive(type: string, event: IDomEvent): void {
    const listeners = this.#listeners.get(type);
    if (listeners === undefined) return;
    for (const listener of Array.from(listeners)) if (listeners.has(listener)) listener(event);
  }
}

/**
 * Sends an event along `path`, from its target to the page. An error of a listener goes up to the
 * test. Returns whether a listener called `preventDefault()`.
 */
export function sendEvent(
  path: readonly MemoryEventTarget[],
  type: string,
  details: EventDetails = {},
): boolean {
  const event = new MemoryEvent(type, path[0], details);
  for (const receiver of path) {
    if (event.isStopped) break;
    receiver.receive(type, event);
  }
  return event.defaultPrevented;
}

/**
 * Sends an event that stays on its target, the first of `path`. The others only see it on its way
 * down.
 */
export function sendOwnEvent(
  [target, ...parents]: readonly [MemoryEventTarget, ...MemoryEventTarget[]],
  type: string,
  details: EventDetails = {},
): void {
  const event = new MemoryEvent(type, target, details);
  for (const receiver of parents.reverse()) receiver.receive(CAPTURE + type, event);
  target.receive(type, event);
}
