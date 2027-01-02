import type { IDomEvent } from "./dom.ts";
import { isSent, KINDS_OF_EVENTS, SENT } from "./event-definitions.ts";
import type { EventName } from "./event-types.ts";
import { readSelectors, type SelectorParts } from "./selector.ts";
import { matchesKey, matchesShortcut, readKey, readShortcut } from "./shortcut.ts";
import type { ElementKind } from "./types.ts";
import { assertFunction, assertObject, describe } from "./validation.ts";
import { type Handler, WATCHED } from "./watched-events.ts";

const isEventName = (event: unknown): event is EventName =>
  typeof event === "string" && (Object.hasOwn(SENT, event) || Object.hasOwn(WATCHED, event));

/** What a call of `on()` asks for. */
export interface IListeningRequest {
  readonly event: EventName;
  /** What to listen to inside, or `undefined` for the element itself. */
  readonly selectors: readonly SelectorParts[] | undefined;
  readonly isExpected: (event: IDomEvent) => boolean;
  readonly handler: Handler;
}

const ENTRIES: ReadonlySet<string> = new Set(["event", "where", "key", "do"]);

/** @throws {TypeError} If `listening` isn't an object that only has what `on()` takes. */
export function assertListening(listening: unknown): asserts listening is Record<string, unknown> {
  assertObject("What to listen to", listening);
  const unknown = Object.keys(listening).find((name) => !ENTRIES.has(name));
  if (unknown !== undefined) {
    throw new TypeError(`on() takes event, where, key and do, but no ${describe(unknown)}`);
  }
}

/** @throws {TypeError} If one of `kinds` has no such event. */
function assertHaveEvent(event: EventName, kinds: readonly ElementKind[]): void {
  const allowed = KINDS_OF_EVENTS[event];
  const wrong = allowed && kinds.find((kind) => !allowed.includes(kind));
  if (wrong !== undefined) {
    throw new TypeError(`The kind ${describe(wrong)} has no event ${describe(event)}`);
  }
}

function readWhere(
  event: EventName,
  kind: ElementKind,
  where: unknown,
): readonly SelectorParts[] | undefined {
  if (where === undefined) {
    assertHaveEvent(event, [kind]);
    return undefined;
  }
  if (!isSent(event)) throw new TypeError(`The event ${describe(event)} takes no where`);
  const selectors = readSelectors(where);
  assertHaveEvent(
    event,
    selectors.map((parts) => parts[parts.length - 1].kind),
  );
  return selectors;
}

type Filter = (event: IDomEvent) => boolean;

/** What the entry `key` keeps, for the events that have one. */
const KEY_FILTERS: Readonly<Partial<Record<EventName, (key: unknown, isMac: boolean) => Filter>>> =
  {
    keyDown: (key, isMac) => {
      const shortcut = readShortcut(key, isMac);
      return (event) => matchesShortcut(shortcut, event, isMac);
    },
    keyUp: (key, isMac) => {
      const read = readKey(key);
      return (event) => matchesKey(read, event, isMac);
    },
  };

function readKeyFilter(event: EventName, key: unknown, isMac: boolean): Filter {
  if (key === undefined) return () => true;
  const createFilter = KEY_FILTERS[event];
  if (createFilter === undefined) {
    throw new TypeError(`The event ${describe(event)} takes no key`);
  }
  return createFilter(key, isMac);
}

/** Chrome sends a "keydown" without a key when it fills a field by itself. */
const isWithoutKey = ({ type, key }: IDomEvent): boolean =>
  type.startsWith("key") && key === undefined;

/**
 * Reads what `on()` of an element of this kind takes.
 * @throws {TypeError} If any of it is wrong.
 */
export function readListening(
  listening: unknown,
  kind: ElementKind,
  isMac: boolean,
): IListeningRequest {
  assertListening(listening);
  const { event, where, key, do: handler } = listening;
  if (!isEventName(event)) throw new TypeError(`There is no event ${describe(event)}`);
  const selectors = readWhere(event, kind, where);
  const isKept = readKeyFilter(event, key, isMac);
  const isExpected = (one: IDomEvent): boolean => !isWithoutKey(one) && isKept(one);
  assertFunction("do", handler);
  return { event, selectors, isExpected, handler: handler as Handler };
}
