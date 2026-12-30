import type { ElementSelector, SelectedKind } from "./selector-types.ts";
import type { Shortcut } from "./shortcut-types.ts";
import type { AnyElement, ElementMap, SelectableElements } from "./types.ts";

/** What listened: an element, or nothing for the page itself. */
type Listened = AnyElement | undefined;

/**
 * What every event has. It goes from its element to the parents, then to the page. `TElement` is the
 * element that listened.
 */
export interface IPageEvent<TElement = Listened> {
  /**
   * The element that listened, or the one that its selector found. The page itself isn't one: its
   * events only have it with a selector.
   */
  readonly element: TElement;
  /**
   * The element it happened on, which may be inside of `element`. For what isn't one of our kinds,
   * such as an SVG icon in a button, the nearest parent that is.
   */
  readonly target: AnyElement;
  /** Skips what the browser does by itself, such as saving the page on Control+S. */
  readonly skipBrowserAction: () => void;
  /** Stops the event here: the parents and the page don't get it. */
  readonly stop: () => void;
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
export interface IKeyEvent<TElement = Listened> extends IPageEvent<TElement> {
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

/** What the pointer does: a mouse, a finger or a pen. */
export interface IPointerEvent<TElement = Listened> extends IPageEvent<TElement> {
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
export interface IValueEvent<TElement = Listened> extends IPageEvent<TElement> {
  /** The new value, but for a checkbox or a radio button. */
  readonly value: ValueOf<TElement>;
  /** Whether a checkbox or a radio button is now checked. */
  readonly checked: CheckedOf<TElement>;
}

/** What opens or closes. */
export interface IOpenEvent<TElement = Listened> extends IPageEvent<TElement> {
  /** Whether it is now open. */
  readonly open: boolean;
}

/** What each `on...` method returns. */
export interface IEventListener {
  /** Stops listening. */
  readonly dispose: () => void;
  readonly [Symbol.dispose]: () => void;
}

/**
 * Listens to the keyboard. With a selector, `handler` is called for the elements inside that it
 * finds, even those that come later. Each method throws a `TypeError` for a wrong argument.
 */
export interface IKeyEventReceiver<
  TElement = Listened,
  TElements extends ElementMap = SelectableElements,
  TListener = IEventListener,
> {
  /**
   * Calls `handler` when exactly the keys of `shortcut` are down, e.g. `"ControlOrMeta+S"`. While a
   * key is held down, it is called again. It isn't while an input method composes a character.
   */
  onKeyDown(shortcut: Shortcut, handler: (event: IKeyEvent<TElement>) => void): TListener;
  /** The same, in the elements that `selector` finds, e.g. `onKeyDown("input", "Enter", save)`. */
  onKeyDown<S extends string>(
    selector: ElementSelector<S>,
    shortcut: Shortcut,
    handler: (event: IKeyEvent<TElements[SelectedKind<S>]>) => void,
  ): TListener;
  /** Calls `handler` for each key that goes down. */
  onKeyDown(handler: (event: IKeyEvent<TElement>) => void): TListener;
  onKeyDown<S extends string>(
    selector: ElementSelector<S>,
    handler: (event: IKeyEvent<TElements[SelectedKind<S>]>) => void,
  ): TListener;
  /** Calls `handler` for each key that goes up. */
  onKeyUp(handler: (event: IKeyEvent<TElement>) => void): TListener;
  onKeyUp<S extends string>(
    selector: ElementSelector<S>,
    handler: (event: IKeyEvent<TElements[SelectedKind<S>]>) => void,
  ): TListener;
}

/**
 * Listens to the pointer. With a selector, `handler` is called for the elements inside that it
 * finds, even those that come later: `list.onClick("button", ({ element }) => ...)`. Each method
 * throws a `TypeError` for a wrong argument.
 */
export interface IPointerEventReceiver<
  TElement = Listened,
  TElements extends ElementMap = SelectableElements,
  TListener = IEventListener,
> {
  /** Calls `handler` for each click of the primary button. Disabled controls have none. */
  onClick(handler: (event: IPointerEvent<TElement>) => void): TListener;
  onClick<S extends string>(
    selector: ElementSelector<S>,
    handler: (event: IPointerEvent<TElements[SelectedKind<S>]>) => void,
  ): TListener;
  /** Calls `handler` for each button that goes down. */
  onPointerDown(handler: (event: IPointerEvent<TElement>) => void): TListener;
  onPointerDown<S extends string>(
    selector: ElementSelector<S>,
    handler: (event: IPointerEvent<TElements[SelectedKind<S>]>) => void,
  ): TListener;
  /** Calls `handler` for each move of the pointer. */
  onPointerMove(handler: (event: IPointerEvent<TElement>) => void): TListener;
  onPointerMove<S extends string>(
    selector: ElementSelector<S>,
    handler: (event: IPointerEvent<TElements[SelectedKind<S>]>) => void,
  ): TListener;
  /** Calls `handler` for each button that goes up. */
  onPointerUp(handler: (event: IPointerEvent<TElement>) => void): TListener;
  onPointerUp<S extends string>(
    selector: ElementSelector<S>,
    handler: (event: IPointerEvent<TElements[SelectedKind<S>]>) => void,
  ): TListener;
}

/**
 * Listens to what the user changes: what the code changes has no event. With a selector, `handler`
 * is called for the elements inside that it finds, even those that come later. Each method throws a
 * `TypeError` for a wrong argument.
 */
export interface IValueEventReceiver<
  TElement = Listened,
  TElements extends ElementMap = SelectableElements,
  TListener = IEventListener,
> {
  /** Calls `handler` for each change, e.g. each character. */
  onValueChanging(handler: (event: IValueEvent<TElement>) => void): TListener;
  onValueChanging<S extends string>(
    selector: ElementSelector<S>,
    handler: (event: IValueEvent<TElements[SelectedKind<S>]>) => void,
  ): TListener;
  /** Calls `handler` once a change is done: for a text field, on Enter or when it loses the focus. */
  onValueChanged(handler: (event: IValueEvent<TElement>) => void): TListener;
  onValueChanged<S extends string>(
    selector: ElementSelector<S>,
    handler: (event: IValueEvent<TElements[SelectedKind<S>]>) => void,
  ): TListener;
}

/** What `onOpenChanged()` can be about. */
type DetailsSelector<S extends string> =
  SelectedKind<S> extends "details" ? ElementSelector<S> : `Not a "details": ${S}`;

/**
 * Listens to what stays on one element: these events don't go to the parents. So only an element can
 * listen to its own, but any parent and the page can listen to those of the elements inside that a
 * selector finds, even those that come later. Each method throws a `TypeError` for a wrong argument.
 */
export interface IInsideEventReceiver<
  TElements extends ElementMap = SelectableElements,
  TListener = IEventListener,
> {
  /** Calls `handler` when the pointer comes over the element, or anything inside. */
  onPointerEnter<S extends string>(
    selector: ElementSelector<S>,
    handler: (event: IPointerEvent<TElements[SelectedKind<S>]>) => void,
  ): TListener;
  /** Calls `handler` when the pointer leaves the element, and all that is inside. */
  onPointerLeave<S extends string>(
    selector: ElementSelector<S>,
    handler: (event: IPointerEvent<TElements[SelectedKind<S>]>) => void,
  ): TListener;
  /** Calls `handler` when the element gets the focus. */
  onFocused<S extends string>(
    selector: ElementSelector<S>,
    handler: (event: IPageEvent<TElements[SelectedKind<S>]>) => void,
  ): TListener;
  /** Calls `handler` when the element loses the focus. */
  onUnfocused<S extends string>(
    selector: ElementSelector<S>,
    handler: (event: IPageEvent<TElements[SelectedKind<S>]>) => void,
  ): TListener;
  /**
   * Calls `handler` when a "details" opens or closes, whether the user or the code did it. A browser
   * says it a little later, and once for several changes in a row.
   */
  onOpenChanged<S extends string>(
    selector: DetailsSelector<S>,
    handler: (event: IOpenEvent<TElements[SelectedKind<S>]>) => void,
  ): TListener;
}

/** Listens to the events that stay on one element, and to those of the elements inside. */
export interface IOwnEventReceiver<
  TElement = Listened,
  TElements extends ElementMap = SelectableElements,
  TListener = IEventListener,
> extends IInsideEventReceiver<TElements, TListener> {
  /** Calls `handler` when the pointer comes over this element, or anything inside. */
  onPointerEnter(handler: (event: IPointerEvent<TElement>) => void): TListener;
  onPointerEnter<S extends string>(
    selector: ElementSelector<S>,
    handler: (event: IPointerEvent<TElements[SelectedKind<S>]>) => void,
  ): TListener;
  /** Calls `handler` when the pointer leaves this element, and all that is inside. */
  onPointerLeave(handler: (event: IPointerEvent<TElement>) => void): TListener;
  onPointerLeave<S extends string>(
    selector: ElementSelector<S>,
    handler: (event: IPointerEvent<TElements[SelectedKind<S>]>) => void,
  ): TListener;
  /** Calls `handler` when this element gets the focus. */
  onFocused(handler: (event: IPageEvent<TElement>) => void): TListener;
  onFocused<S extends string>(
    selector: ElementSelector<S>,
    handler: (event: IPageEvent<TElements[SelectedKind<S>]>) => void,
  ): TListener;
  /** Calls `handler` when this element loses the focus. */
  onUnfocused(handler: (event: IPageEvent<TElement>) => void): TListener;
  onUnfocused<S extends string>(
    selector: ElementSelector<S>,
    handler: (event: IPageEvent<TElements[SelectedKind<S>]>) => void,
  ): TListener;
}

/** Listens to a "details" that opens or closes, itself or inside. */
export interface IOpenEventReceiver<
  TElement = Listened,
  TElements extends ElementMap = SelectableElements,
  TListener = IEventListener,
> {
  /**
   * Calls `handler` when this element opens or closes, whether the user or the code did it. A
   * browser says it a little later, and once for several changes in a row.
   */
  onOpenChanged(handler: (event: IOpenEvent<TElement>) => void): TListener;
  onOpenChanged<S extends string>(
    selector: DetailsSelector<S>,
    handler: (event: IOpenEvent<TElements[SelectedKind<S>]>) => void,
  ): TListener;
}

/** What the page and its elements can both listen to, from their own elements or those inside. */
export interface IPageEventReceiver<
  TElement = Listened,
  TElements extends ElementMap = SelectableElements,
  TListener = IEventListener,
>
  extends
    IKeyEventReceiver<TElement, TElements, TListener>,
    IPointerEventReceiver<TElement, TElements, TListener>,
    IValueEventReceiver<TElement, TElements, TListener>,
    IInsideEventReceiver<TElements, TListener> {}

/** What an element can listen to. */
export interface IElementEventReceiver<
  TElement = Listened,
  TElements extends ElementMap = SelectableElements,
  TListener = IEventListener,
>
  extends
    IKeyEventReceiver<TElement, TElements, TListener>,
    IPointerEventReceiver<TElement, TElements, TListener>,
    IValueEventReceiver<TElement, TElements, TListener>,
    IOwnEventReceiver<TElement, TElements, TListener> {}
