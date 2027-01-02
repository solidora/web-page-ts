import type { IDomDocument, IDomElement, IDomEvent, IDomEventTarget } from "./dom.ts";
import type { WatchedEventName } from "./event-definitions.ts";
import type { ISize } from "./event-types.ts";
import type { AnyElement } from "./types.ts";
import type { IPageView } from "./view.ts";

/** What an element that listens needs from its page. */
export interface IEventContext {
  readonly document: IDomDocument;
  readonly view: IPageView;
  /** Whether `ControlOrMeta` is Command. */
  readonly isMac: boolean;
  /** Our element for `dom`, or for its nearest parent that is of one of our kinds. */
  readonly nearestTo: (dom: unknown) => AnyElement;
}

export type Handler = (event: object) => void;

/** Calls `handler` for what the view of the page says. Returns what stops it. */
type Watch = (source: IDomElement, context: IEventContext, handler: Handler) => () => void;

/** Listens to `type` on `target`. Returns what stops it. */
export function listenTo(
  target: IDomEventTarget,
  type: string,
  listener: (event: IDomEvent) => void,
  isCapture = false,
): () => void {
  target.addEventListener(type, listener, isCapture);
  return () => target.removeEventListener(type, listener, isCapture);
}

export const isBody = (dom: IDomElement): boolean => dom.localName === "body";

const watchSize: Watch = (source, { view, nearestTo }, handler) => {
  const tell = (size: ISize): void =>
    handler(
      Object.freeze({ listenedElement: nearestTo(source), size: Object.freeze({ ...size }) }),
    );
  return isBody(source)
    ? listenTo(view.window, "resize", () => tell(view.size))
    : view.observeSize(source, tell);
};

const watchVisibility: Watch = (source, { view, document, nearestTo }, handler) =>
  listenTo(document, "visibilitychange", () =>
    handler(Object.freeze({ listenedElement: nearestTo(source), visible: view.isVisible })),
  );

const watchSelection: Watch = (source, { view, document, nearestTo }, handler) => {
  let told = view.selected;
  return listenTo(document, "selectionchange", () => {
    const { text, holder } = view.selected;
    // A browser also says each move of the caret.
    if (text === told.text && holder === told.holder) return;
    told = { text, holder };
    handler(
      Object.freeze({
        listenedElement: nearestTo(source),
        triggeringElement: nearestTo(holder),
        text,
      }),
    );
  });
};

/** How to listen to the events that come from elsewhere than the element. */
export const WATCHED: Readonly<Record<WatchedEventName, Watch>> = {
  sizeChanged: watchSize,
  visibilityChanged: watchVisibility,
  selectionChanged: watchSelection,
};
