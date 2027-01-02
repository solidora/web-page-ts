import type { ElementSelector, SelectedKind } from "./selector-types.ts";
import type { Shortcut, ShortcutKey } from "./shortcut-types.ts";
import type { AnyElement, ElementKind, ElementMap, SelectableElements } from "./types.ts";

/** What is told of an element. `TElement` is the element that listened. */
export interface IElementEvent<TElement = AnyElement> {
  /** The element that is listened to, or the one that `where` found. */
  readonly listenedElement: TElement;
  /**
   * The element that the event comes from, which may be inside of `listenedElement`. For what isn't
   * one of our kinds, such as an SVG icon in a button, the nearest parent that is, and the body at
   * last.
   */
  readonly triggeringElement: AnyElement;
}

/** What goes from its element to the parents, then to the body. */
export interface IStoppableEvent<TElement = AnyElement> extends IElementEvent<TElement> {
  /** Stops the event here: the parents and the body don't get it. */
  readonly stopPropagation: () => void;
}

/** What the browser answers to by itself. */
export interface IPageEvent<TElement = AnyElement> extends IStoppableEvent<TElement> {
  /** Skips what the browser does by itself, such as saving the page on Control+S. */
  readonly skipBrowserAction: () => void;
}

/** The keys that are held down. */
export interface IModifiers {
  readonly control: boolean;
  readonly alt: boolean;
  readonly shift: boolean;
  /** Command on a Mac, or the Windows key. */
  readonly meta: boolean;
}

/** A key that goes down or up. */
export interface IKeyEvent<TElement = AnyElement> extends IPageEvent<TElement> {
  /** What the key gives, e.g. `"s"`, `"S"`, `"?"` or `"Enter"`. */
  readonly key: string;
  /** Whether the event comes from the key being held down. */
  readonly isRepeated: boolean;
  readonly modifiers: IModifiers;
}

/** Where the pointer is, in pixels, from the top left corner of what the browser shows. */
export interface IPosition {
  readonly x: number;
  readonly y: number;
}

/** A button of the pointer: `"extra"` is for any other one, such as those on the side of a mouse. */
export type PointerButton = "primary" | "middle" | "secondary" | "extra";

/** What is known of the pointer: a mouse, a finger or a pen. */
export interface IPointerDetails {
  readonly position: IPosition;
  /** The button that this is about, or `undefined` when there is none, as for a move. */
  readonly button: PointerButton | undefined;
  /**
   * The number of this button, for the `"extra"` ones: 4 or more. The others are 1 for `"primary"`,
   * 2 for `"middle"` and 3 for `"secondary"`, but their names are safer: a system may count them in
   * another order.
   */
  readonly buttonNumber: number | undefined;
  readonly modifiers: IModifiers;
}

/** What the pointer does. */
export interface IPointerEvent<TElement = AnyElement>
  extends IPageEvent<TElement>, IPointerDetails {}

/** The pointer that comes over an element, or leaves it. */
export interface IPointerOverEvent<TElement = AnyElement>
  extends IElementEvent<TElement>, IPointerDetails {}

/** The value of a field. A checkbox or a radio button has `checked` instead. */
type ValueOf<TElement> = TElement extends { readonly checked: boolean }
  ? undefined
  : TElement extends { readonly value: infer TValue }
    ? TValue
    : string | number | undefined;

type CheckedOf<TElement> = TElement extends { readonly checked: boolean }
  ? boolean
  : TElement extends { readonly value: unknown }
    ? undefined
    : boolean | undefined;

/** A field that the user changes. */
export interface IValueEvent<TElement = AnyElement> extends IStoppableEvent<TElement> {
  /** The new value, but for a checkbox or a radio button. */
  readonly value: ValueOf<TElement>;
  /** Whether a checkbox or a radio button is now checked. */
  readonly checked: CheckedOf<TElement>;
}

/** What opens or closes. */
export interface IOpenEvent<TElement = AnyElement> extends IElementEvent<TElement> {
  /** Whether it is now open. */
  readonly open: boolean;
}

/** A width and a height, in pixels. */
export interface ISize {
  readonly width: number;
  readonly height: number;
}

/** What has another size: it has no `triggeringElement`, and nothing to skip or to stop. */
export interface ISizeEvent<TElement = AnyElement> {
  /** The element that listened. */
  readonly listenedElement: TElement;
  /**
   * The new size of the element, with its borders. For the body, that of the part of the browser
   * that shows the page.
   */
  readonly size: ISize;
}

/** The page that the user begins or stops seeing, e.g. when they choose another tab. */
export interface IVisibilityEvent<TElement = AnyElement> {
  /** The body. */
  readonly listenedElement: TElement;
  /** Whether the user can now see the page. */
  readonly visible: boolean;
}

/** The text that the user selects. */
export interface ISelectionEvent<TElement = AnyElement> {
  /** The body. */
  readonly listenedElement: TElement;
  /**
   * The element that contains all the selection: the field, when it is in one. For a whole element,
   * some browsers give its parent.
   */
  readonly triggeringElement: AnyElement;
  /** What is selected now, or `""` for nothing. */
  readonly text: string;
}

/** The user who is about to leave the page, or to close it. */
export interface ILeavingEvent {
  /**
   * Makes the browser ask the user whether they really leave, e.g. when something isn't saved. The
   * browser chooses the words, and only asks those who have already used the page.
   */
  readonly askToConfirm: () => void;
}

/** What `on()` returns. */
export interface IEventListener {
  /** Stops listening. */
  readonly dispose: () => void;
  readonly [Symbol.dispose]: () => void;
}

/** Each event, by the name that `on()` takes, for the element that listens. */
export interface IElementEvents<TElement = AnyElement> {
  /** A click of the primary button. Disabled controls have none. */
  readonly click: IPointerEvent<TElement>;
  /** A button of the pointer goes down. */
  readonly pointerDown: IPointerEvent<TElement>;
  readonly pointerMove: IPointerEvent<TElement>;
  /** A button of the pointer goes up. */
  readonly pointerUp: IPointerEvent<TElement>;
  /** The pointer comes over the element, or anything inside. For the body, over the page. */
  readonly pointerEnter: IPointerOverEvent<TElement>;
  /** The pointer leaves the element, and all that is inside. For the body, it leaves the page. */
  readonly pointerLeave: IPointerOverEvent<TElement>;
  /** A key goes down, and again while it is held. `key` can say which one, or which shortcut. */
  readonly keyDown: IKeyEvent<TElement>;
  /** A key goes up. `key` can say which one, whatever else is held. */
  readonly keyUp: IKeyEvent<TElement>;
  /** The user changes a field: each character of a text. What the code changes has no event. */
  readonly valueChanging: IValueEvent<TElement>;
  /** The user is done with a change: for a text, on Enter or when the field loses the focus. */
  readonly valueChanged: IValueEvent<TElement>;
  /** The element gets the focus. */
  readonly focused: IElementEvent<TElement>;
  /** The element loses the focus. */
  readonly unfocused: IElementEvent<TElement>;
  /**
   * The element has another size, whatever the reason. A browser says it a little later, and once
   * for several changes in a row. It says nothing for what is in a line of text, such as a "span".
   */
  readonly sizeChanged: ISizeEvent<TElement>;
  /**
   * A "details" opens or closes, whether the user or the code did it. A browser says it a little
   * later, and once for several changes in a row.
   */
  readonly openChanged: IOpenEvent<TElement>;
  /** What the element shows is there, e.g. the file of an image. It isn't told when it already was. */
  readonly loaded: IElementEvent<TElement>;
  /** What the element shows is missing, or can't be read. */
  readonly loadFailed: IElementEvent<TElement>;
  /** On the body: the user begins or stops seeing the page. */
  readonly visibilityChanged: IVisibilityEvent<TElement>;
  /** On the body: another text is selected, on the page or in a field. */
  readonly selectionChanged: ISelectionEvent<TElement>;
}

/** The name of each event. */
export type EventName = keyof IElementEvents;

/** The events that only some kinds of elements have. */
export interface IKindsOfEvents {
  readonly openChanged: "details";
  readonly loaded: "embed" | "iframe" | "img" | "object" | "track";
  readonly loadFailed: "audio" | "img" | "object" | "source" | "track" | "video";
  readonly visibilityChanged: "body";
  readonly selectionChanged: "body";
}

/** The events that an element of this kind has. */
export type EventNameOf<TKind> = {
  [E in EventName]: E extends keyof IKindsOfEvents
    ? [TKind] extends [IKindsOfEvents[E]]
      ? E
      : never
    : E;
}[EventName];

/** The events of the elements inside that `where` can find. */
export type InsideEventName = Exclude<
  EventName,
  "sizeChanged" | "visibilityChanged" | "selectionChanged"
>;

/** What `key` can be for each event. */
type KeyOf<E extends EventName> = E extends "keyDown"
  ? Shortcut | undefined
  : E extends "keyUp"
    ? ShortcutKey | undefined
    : undefined;

/** The events that `key` is for. */
interface IKeyChoice<E extends EventName> {
  /**
   * For `"keyDown"`, a shortcut, e.g. `"ControlOrMeta+S"`: exactly these keys have to be down. For
   * `"keyUp"`, a key, e.g. `"Space"`. Default: every key.
   */
  readonly key?: KeyOf<E>;
}

/** What an element listens to on itself, with all that is inside. */
export interface IListening<E extends EventName, TElement = AnyElement> extends IKeyChoice<E> {
  readonly event: E;
  readonly where?: undefined;
  /** What to call each time. */
  readonly do: (event: IElementEvents<TElement>[E]) => void;
}

/** What an element can listen to on itself, for any of these events. */
export type OwnListening<TName extends EventName, TElement = AnyElement> = {
  readonly [E in TName]: IListening<E, TElement>;
}[TName];

/** What `where` can find for an event: some events are only for some kinds. */
type WhereOf<E extends EventName, S extends string> =
  E extends EventNameOf<SelectedKind<S>> ? ElementSelector<S> : `Has no "${E}": ${S}`;

/** What an element listens to on the elements inside that a selector finds. */
export interface IInsideListening<
  E extends EventName,
  S extends string,
  TElements extends ElementMap = SelectableElements,
> extends IKeyChoice<E> {
  readonly event: E;
  /**
   * The elements inside to listen to, even those that come later, e.g. `"button.remove"`. `listenedElement`
   * is then the one that it finds.
   */
  readonly where: WhereOf<E, S>;
  /** What to call each time. */
  readonly do: (event: IElementEvents<TElements[SelectedKind<S>]>[E]) => void;
}

/**
 * Listens to events. Ask for it in the code that only needs some of them, e.g.
 * `IEventReceiver<"pointerDown" | "pointerMove">`: every element is one.
 */
export interface IEventReceiver<
  TName extends EventName = EventNameOf<ElementKind>,
  TElement = AnyElement,
  TInsideName extends EventName = TName & InsideEventName,
  TElements extends ElementMap = SelectableElements,
  TListener = IEventListener,
> {
  /**
   * Calls `do` for each of these events on this element, or on what is inside, e.g.
   * `on({ event: "click", do: ({ listenedElement }) => listenedElement.remove() })`. `where` is a selector for only
   * some of the elements inside, e.g. `on({ event: "click", where: "button.remove", do: remove })`.
   * @throws {TypeError} If any of it is wrong, or this kind of element has no such event.
   */
  on(listening: OwnListening<TName, TElement>): TListener;
  on<E extends TInsideName, S extends string>(
    listening: IInsideListening<E, S, TElements>,
  ): TListener;
}

/** What an element of this kind can listen to. */
export interface IElementEventReceiver<
  TKind = ElementKind,
  TElement = AnyElement,
  TElements extends ElementMap = SelectableElements,
  TListener = IEventListener,
> extends IEventReceiver<EventNameOf<TKind>, TElement, InsideEventName, TElements, TListener> {}

/** What the page itself can listen to: everything else is about an element, such as the body. */
export interface ILeavingReceiver {
  /**
   * Calls `do` when the user is about to leave the page.
   * @throws {TypeError} If any of it is wrong.
   */
  on(listening: {
    readonly event: "leaving";
    readonly do: (event: ILeavingEvent) => void;
  }): IEventListener;
}
