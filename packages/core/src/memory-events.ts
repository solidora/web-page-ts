import type { IDomEvent, IDomEventTarget } from "./dom.ts";

type Listener = (event: IDomEvent) => void;

/** What an event has, but for its target and its methods. */
export type EventDetails = Omit<IDomEvent, "target" | "preventDefault" | "stopPropagation">;

/** An event of the page in memory. */
class MemoryEvent implements IDomEvent {
  readonly target: unknown;
  defaultPrevented = false;
  isStopped = false;

  constructor(target: unknown, details: EventDetails) {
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

/** Keeps listeners, as the DOM's `EventTarget`. */
export class MemoryEventTarget implements IDomEventTarget {
  readonly #listeners = new Map<string, Set<Listener>>();

  addEventListener(type: string, listener: Listener): void {
    const listeners = this.#listeners.get(type) ?? new Set();
    this.#listeners.set(type, listeners.add(listener));
  }

  removeEventListener(type: string, listener: Listener): void {
    this.#listeners.get(type)?.delete(listener);
  }

  /** Calls the listeners of now that are still there at their turn. */
  receive(type: string, event: IDomEvent): void {
    const listeners = this.#listeners.get(type) ?? new Set();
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
  const event = new MemoryEvent(path[0], details);
  for (const receiver of path) {
    if (event.isStopped) break;
    receiver.receive(type, event);
  }
  return event.defaultPrevented;
}
