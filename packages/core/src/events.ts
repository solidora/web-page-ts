import type { IDomDocument, IDomElement, IDomEvent, IDomEventTarget } from "./dom.ts";
import { ancestryOf, isElement } from "./ancestry.ts";
import {
  type IEventDefinition,
  isOpen,
  isSent,
  SENT,
  type SentEventName,
} from "./event-definitions.ts";
import type { EventName, IElementEvent, IEventListener } from "./event-types.ts";
import { assertListening, type IListeningRequest, readListening } from "./listening.ts";
import { isSelected, type SelectorParts } from "./selector.ts";
import { assertFunction } from "./validation.ts";
import { type Handler, type IEventContext, isBody, listenTo, WATCHED } from "./watched-events.ts";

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
function createOpenFilter(source: IDomElement): (dom: IDomElement) => boolean {
  const told = new WeakMap<IDomElement, boolean>();
  const known = Array.from(source.getElementsByTagName("details"));
  for (const dom of [source, ...known]) told.set(dom, isOpen(dom));
  return (dom) => {
    const isNew = (told.get(dom) ?? openAtFirst.get(dom)) !== isOpen(dom);
    told.set(dom, isOpen(dom));
    return isNew;
  };
}

const isRoot = ({ target }: IDomEvent): boolean =>
  isElement(target) && target.parentElement === null;

/** How to listen to an event on `source`. */
interface IRoute {
  readonly from: IDomEventTarget;
  readonly isCapture: boolean;
  readonly find: Finder;
}

/** What stays on `source` itself. */
function ownRouteOf(source: IDomElement, document: IDomDocument, event: SentEventName): IRoute {
  // A browser also shows what is around the native body.
  return isBody(source) && (event === "pointerEnter" || event === "pointerLeave")
    ? { from: document, isCapture: true, find: (one) => (isRoot(one) ? source : undefined) }
    : { from: source, isCapture: false, find: () => source };
}

/**
 * The body gets the events of all that the page displays. What stays on its element doesn't come up
 * to `source`, but goes through it on its way down.
 */
function routeOf(
  source: IDomElement,
  document: IDomDocument,
  event: SentEventName,
  selectors: readonly SelectorParts[] | undefined,
): IRoute {
  const { isOwn = false } = SENT[event];
  const from = isBody(source) ? document : source;
  if (selectors !== undefined) {
    const find = (isOwn ? findTarget : findInside)(source, selectors);
    return { from, isCapture: isOwn, find };
  }
  return isOwn
    ? ownRouteOf(source, document, event)
    : { from, isCapture: false, find: () => source };
}

/** What filters the elements of an event: only a "details" may have nothing new to tell. */
const createFilter = (source: IDomElement, event: EventName): ((dom: IDomElement) => boolean) =>
  event === "openChanged" ? createOpenFilter(source) : () => true;

function listenToSent(
  source: IDomElement,
  context: IEventContext,
  event: SentEventName,
  { selectors, isExpected, handler }: IListeningRequest,
): () => void {
  const { from, isCapture, find } = routeOf(source, context.document, event, selectors);
  const isNews = createFilter(source, event);
  const listener = (one: IDomEvent): void => {
    if (!isExpected(one)) return;
    const dom = find(one);
    if (dom !== undefined && isNews(dom)) handler(readEvent(SENT[event], context, one, dom));
  };
  return listenTo(from, SENT[event].type, listener, isCapture);
}

const createListener = (dispose: () => void): IEventListener =>
  Object.freeze({ dispose, [Symbol.dispose]: dispose });

/**
 * Listens to the events of `source`, and gives them as ours. `listening` is what `on()` takes.
 * @throws {TypeError} If any of it is wrong.
 */
export function listen(
  source: IDomElement,
  context: IEventContext,
  listening: unknown,
): IEventListener {
  const request = readListening(listening, context.nearestTo(source).kind, context.isMac);
  const { event, handler } = request;
  return createListener(
    isSent(event)
      ? listenToSent(source, context, event, request)
      : WATCHED[event](source, context, handler),
  );
}

/**
 * Listens to the user who leaves the page.
 * @throws {TypeError} If `listening` is about anything else.
 */
export function listenToLeaving({ view }: IEventContext, listening: unknown): IEventListener {
  assertListening(listening);
  const { event, where, key, do: handler } = listening;
  if (event !== "leaving" || where !== undefined || key !== undefined) {
    throw new TypeError(
      'The page itself only has the event "leaving", without where or key: for the others, use on() of an element or of page.body',
    );
  }
  assertFunction("do", handler);
  return createListener(
    listenTo(view.window, "beforeunload", (one) =>
      (handler as Handler)(Object.freeze({ askToConfirm: () => one.preventDefault() })),
    ),
  );
}

/** What the code can do to an event: one that stays on its element is also already done. */
const methodsOf = ({ isOwn, isDone }: IEventDefinition, event: IDomEvent): object => ({
  ...(!isOwn && { stopPropagation: () => event.stopPropagation() }),
  ...(!isOwn && !isDone && { skipBrowserAction: () => event.preventDefault() }),
});

/** Our event for the one of the DOM that `dom` listened to. */
function readEvent(
  definition: IEventDefinition,
  context: IEventContext,
  event: IDomEvent,
  dom: IDomElement,
): Readonly<IElementEvent> {
  const target = context.nearestTo(event.target);
  return Object.freeze({
    listenedElement: context.nearestTo(dom),
    triggeringElement: target,
    ...methodsOf(definition, event),
    ...definition.read(event, target),
  });
}
