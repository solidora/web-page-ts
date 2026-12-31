import type { IDomEvent, IDomEventTarget } from "@solidora/web-page";
import { missing, withGaps } from "./gap.ts";

/** The events that any page also sends on the way down to their target. */
const SENT_DOWN: ReadonlySet<string> = new Set([
  "blur",
  "focus",
  "pointerenter",
  "pointerleave",
  "toggle",
]);

/** What a listener can be given. */
export type CompatListener = EventListenerOrEventListenerObject | null;

/** What `addEventListener()` can be given last. */
export type CompatOptions = AddEventListenerOptions | boolean | undefined;

interface IListening {
  readonly type: string;
  readonly listener: CompatListener;
  readonly isCapture: boolean;
  /** What core's document calls. */
  readonly receive: (event: IDomEvent) => void;
}

/** What only some events have. */
const DETAILS = [
  "altKey",
  "button",
  "clientX",
  "clientY",
  "code",
  "ctrlKey",
  "isComposing",
  "key",
  "metaKey",
  "repeat",
  "shiftKey",
] as const;

/** An event with the DOM's names. */
class CompatEvent implements Pick<
  Event,
  "currentTarget" | "defaultPrevented" | "preventDefault" | "stopPropagation" | "target" | "type"
> {
  readonly #event: IDomEvent;
  readonly type: string;
  readonly target: EventTarget;
  currentTarget: EventTarget | null = null;

  constructor(event: IDomEvent, target: EventTarget) {
    this.#event = event;
    this.type = event.type;
    this.target = target;
    const details = DETAILS.filter((name) => event[name] !== undefined);
    Object.assign(this, Object.fromEntries(details.map((name) => [name, event[name]])));
  }

  get defaultPrevented(): boolean {
    return this.#event.defaultPrevented;
  }

  preventDefault(): void {
    this.#event.preventDefault();
  }

  stopPropagation(): void {
    this.#event.stopPropagation();
  }
}

/** Calls `listener` as the DOM does. */
export function callListener(listener: EventListenerOrEventListenerObject, event: Event): void {
  if (typeof listener === "function") listener.call(event.currentTarget!, event);
  else listener.handleEvent(event);
}

/** Gives the events of core's document to the listeners of the code. */
export interface IEventSender {
  /** Gives `event` to `listener`, which was added to `receiver`. */
  send(event: IDomEvent, listener: EventListenerOrEventListenerObject, receiver: unknown): void;
}

/** Makes the events that listeners get: the same one for all the listeners of an event. */
export class CompatEvents implements IEventSender {
  readonly #known = new WeakMap<IDomEvent, { readonly own: CompatEvent; readonly event: Event }>();
  readonly #targetOf: (target: unknown) => EventTarget;

  /** @param targetOf Gives what the code knows for a target of the document in memory. */
  constructor(targetOf: (target: unknown) => EventTarget) {
    this.#targetOf = targetOf;
  }

  /** Gives `event` to `listener`, which was added to `receiver`. */
  send(event: IDomEvent, listener: EventListenerOrEventListenerObject, receiver: unknown): void {
    const { own, event: sent } = this.#of(event);
    own.currentTarget = this.#targetOf(receiver);
    try {
      callListener(listener, sent);
    } finally {
      own.currentTarget = null;
    }
  }

  #of(event: IDomEvent): { readonly own: CompatEvent; readonly event: Event } {
    let known = this.#known.get(event);
    if (known === undefined) {
      const own = new CompatEvent(event, this.#targetOf(event.target));
      known = { own, event: withGaps(own, `a "${event.type}" event`) as unknown as Event };
      this.#known.set(event, known);
    }
    return known;
  }
}

const settingsOf = (options: CompatOptions): AddEventListenerOptions =>
  typeof options === "object" ? options : { capture: options };

/** @throws {Error} If a listener would never get this event in tests, unlike in a browser. */
function assertIsHeard(type: string, isCapture: boolean): void {
  if (isCapture && !SENT_DOWN.has(type)) throw missing(`Listening to "${type}" with "capture"`);
}

/** Calls `act` once `signal` is aborted, or now if it already is. */
function whenAborted(signal: AbortSignal | undefined, act: () => void): void {
  if (signal?.aborted) act();
  else signal?.addEventListener("abort", act, { once: true });
}

/** The listeners of an element, or of the document. */
export class Listeners {
  readonly #dom: IDomEventTarget;
  readonly #events: IEventSender;
  readonly #all = new Set<IListening>();

  constructor(dom: IDomEventTarget, events: IEventSender) {
    this.#dom = dom;
    this.#events = events;
  }

  add(type: string, listener: CompatListener, options: CompatOptions): void {
    const { capture: isCapture = false, once: isOnce = false, signal } = settingsOf(options);
    if (listener === null || this.#find(type, listener, isCapture)) return;
    assertIsHeard(type, isCapture);
    const remove = (): void => this.remove(type, listener, isCapture);
    const receive = (event: IDomEvent): void => {
      if (isOnce) remove();
      this.#events.send(event, listener, this.#dom);
    };
    this.#all.add({ type, listener, isCapture, receive });
    this.#dom.addEventListener(type, receive, isCapture);
    whenAborted(signal, remove);
  }

  remove(type: string, listener: CompatListener, options?: EventListenerOptions | boolean): void {
    const { capture: isCapture = false } = settingsOf(options);
    const listening = this.#find(type, listener, isCapture);
    if (listening === undefined) return;
    this.#all.delete(listening);
    this.#dom.removeEventListener(type, listening.receive, isCapture);
  }

  #find(type: string, listener: CompatListener, isCapture: boolean): IListening | undefined {
    return Array.from(this.#all).find(
      (one) => one.type === type && one.listener === listener && one.isCapture === isCapture,
    );
  }
}
